# The db-provisioner function: creates a team's database on its first deploy (FR-013a, research
# R13, contracts/db-provisioner.md). Team deploys may invoke it but still can't run tasks: the
# function checks the caller's GitHub token, derives the team itself, and runs db-admin with a
# command it builds (`provision <slug>`). It never sees the master login.

data "archive_file" "db_provisioner" {
  type        = "zip"
  output_path = "${path.module}/.build/db-provisioner.zip"

  source {
    filename = "index.mjs"
    content  = file("${path.module}/../db-provisioner/index.mjs")
  }
  source {
    filename = "token.mjs"
    content  = file("${path.module}/../db-provisioner/token.mjs")
  }
}

locals {
  db_provisioner_name = "${local.name}-db-provisioner"
}

resource "aws_cloudwatch_log_group" "db_provisioner" {
  name              = "/aws/lambda/${local.db_provisioner_name}"
  retention_in_days = 7
}

data "aws_iam_policy_document" "lambda_trust" {
  statement {
    actions = ["sts:AssumeRole"]
    principals {
      type        = "Service"
      identifiers = ["lambda.amazonaws.com"]
    }
  }
}

resource "aws_iam_role" "db_provisioner" {
  name               = local.db_provisioner_name
  assume_role_policy = data.aws_iam_policy_document.lambda_trust.json
}

# Exactly the db-provisioner row in contracts/aws-iam.md.
data "aws_iam_policy_document" "db_provisioner" {
  statement {
    sid       = "RunDbAdminOnly"
    actions   = ["ecs:RunTask"]
    resources = ["arn:aws:ecs:${var.region}:${local.account_id}:task-definition/${aws_ecs_task_definition.db_admin.family}:*"]
    condition {
      test     = "ArnEquals"
      variable = "ecs:cluster"
      values   = [aws_ecs_cluster.launchpad.arn]
    }
  }

  statement {
    sid       = "WatchItsTasks"
    actions   = ["ecs:DescribeTasks"]
    resources = ["arn:aws:ecs:${var.region}:${local.account_id}:task/${aws_ecs_cluster.launchpad.name}/*"]
  }

  statement {
    sid       = "PassDbAdminRoles"
    actions   = ["iam:PassRole"]
    resources = [aws_iam_role.task_execution.arn, aws_iam_role.db_admin_task.arn]
    condition {
      test     = "StringEquals"
      variable = "iam:PassedToService"
      values   = ["ecs-tasks.amazonaws.com"]
    }
  }

  statement {
    sid       = "CheckDatabaseExists"
    actions   = ["secretsmanager:DescribeSecret"]
    resources = ["${local.secret_arn}/*/database-url*"]
  }

  statement {
    sid       = "OwnLogs"
    actions   = ["logs:CreateLogStream", "logs:PutLogEvents"]
    resources = ["${aws_cloudwatch_log_group.db_provisioner.arn}:*"]
  }
}

resource "aws_iam_role_policy" "db_provisioner" {
  name   = local.db_provisioner_name
  role   = aws_iam_role.db_provisioner.id
  policy = data.aws_iam_policy_document.db_provisioner.json
}

resource "aws_lambda_function" "db_provisioner" {
  function_name    = local.db_provisioner_name
  description      = "Creates a Launchpad team's database on its first deploy"
  role             = aws_iam_role.db_provisioner.arn
  runtime          = "nodejs24.x"
  handler          = "index.handler"
  filename         = data.archive_file.db_provisioner.output_path
  source_code_hash = data.archive_file.db_provisioner.output_base64sha256
  architectures    = ["arm64"]
  memory_size      = 256
  timeout          = 300
  # No reserved concurrency: this account's limit is 50 and AWS keeps all 50 unreserved, so any
  # reservation is refused. Each repo's deploys already queue, and the function only runs
  # db-admin when the team's secret is missing, so one team can't start many tasks.

  environment {
    variables = {
      PREFIX          = var.prefix
      ORG             = var.github_org
      ORG_ID          = var.github_org_id
      CLUSTER         = aws_ecs_cluster.launchpad.name
      TASK_DEFINITION = aws_ecs_task_definition.db_admin.family
      SUBNETS         = join(",", data.aws_subnets.default.ids)
      APPS_SG         = aws_security_group.apps.id
      SECRET_PREFIX   = "launchpad/${var.prefix}/"
    }
  }

  depends_on = [aws_cloudwatch_log_group.db_provisioner, aws_iam_role_policy.db_provisioner]

  lifecycle {
    precondition {
      condition     = can(regex("^[1-9][0-9]*$", var.github_org_id))
      error_message = "github_org_id must be set (event.json githubOrgId): the function checks it."
    }
  }
}
