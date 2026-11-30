# The role every team repo's Deploy workflow assumes through GitHub OIDC. No keys anywhere.
# Exactly the permissions in specs/002-aws-launchpad/contracts/aws-iam.md (row team-deploy).

data "aws_iam_openid_connect_provider" "github" {
  url = "https://token.actions.githubusercontent.com"
}

locals {
  service_arn   = "arn:aws:ecs:${var.region}:${local.account_id}:service/${aws_ecs_cluster.launchpad.name}"
  ecr_repo_arn  = "arn:aws:ecr:${var.region}:${local.account_id}:repository/${var.prefix}"
  log_group_arn = "arn:aws:logs:${var.region}:${local.account_id}:log-group:/launchpad/${var.prefix}"
  ssm_arn       = "arn:aws:ssm:${var.region}:${local.account_id}:parameter/launchpad/${var.prefix}"
}

data "aws_iam_policy_document" "team_deploy_trust" {
  statement {
    actions = ["sts:AssumeRoleWithWebIdentity"]
    principals {
      type        = "Federated"
      identifiers = [data.aws_iam_openid_connect_provider.github.arn]
    }
    condition {
      test     = "StringEquals"
      variable = "token.actions.githubusercontent.com:aud"
      values   = ["sts.amazonaws.com"]
    }
    # Only repos named <prefix>-* in our org (team repos and smoke-test repos), in either the
    # standard subject format or GitHub's immutable one (repo:Org@<id>/<repo>@<id>:…).
    condition {
      test     = "StringLike"
      variable = "token.actions.githubusercontent.com:sub"
      values = concat(
        ["repo:${var.github_org}/${var.prefix}-*:*"],
        var.github_org_id != "" ? ["repo:${var.github_org}@${var.github_org_id}/${var.prefix}-*@*:*"] : [],
      )
    }
  }
}

resource "aws_iam_role" "team_deploy" {
  name                 = "${local.name}-team-deploy"
  assume_role_policy   = data.aws_iam_policy_document.team_deploy_trust.json
  max_session_duration = 3600
}

data "aws_iam_policy_document" "team_deploy" {
  statement {
    sid       = "EcrLogin"
    actions   = ["ecr:GetAuthorizationToken"]
    resources = ["*"]
  }

  statement {
    sid       = "EcrCreateTaggedRepo"
    actions   = ["ecr:CreateRepository", "ecr:TagResource"]
    resources = ["${local.ecr_repo_arn}/*"]
    condition {
      test     = "StringEquals"
      variable = "aws:RequestTag/${var.event_tag.key}"
      values   = [var.event_tag.value]
    }
  }

  statement {
    sid = "EcrPushOwnPrefix"
    actions = [
      "ecr:BatchCheckLayerAvailability",
      "ecr:BatchGetImage",
      "ecr:CompleteLayerUpload",
      "ecr:DescribeImages",
      "ecr:DescribeRepositories",
      "ecr:GetDownloadUrlForLayer",
      "ecr:InitiateLayerUpload",
      "ecr:PutImage",
      "ecr:UploadLayerPart",
    ]
    resources = ["${local.ecr_repo_arn}/*"]
  }

  statement {
    sid = "ExpressServices"
    actions = [
      "ecs:CreateExpressGatewayService",
      "ecs:UpdateExpressGatewayService",
      "ecs:DescribeExpressGatewayService",
      "ecs:DescribeServices",
      "ecs:TagResource",
    ]
    resources = ["${local.service_arn}/${var.prefix}-*"]
  }

  # Express Mode registers the task definition and the underlying ECS service under the
  # caller's identity (family "<cluster>-<service>"), discovered on the first real deploy.
  statement {
    sid = "ExpressTaskDefinitions"
    actions = [
      "ecs:RegisterTaskDefinition",
      "ecs:TagResource",
    ]
    resources = [
      "arn:aws:ecs:${var.region}:${local.account_id}:task-definition/${aws_ecs_cluster.launchpad.name}-${var.prefix}-*:*",
    ]
  }

  statement {
    sid       = "ExpressUnderlyingService"
    actions   = ["ecs:CreateService", "ecs:UpdateService"]
    resources = ["${local.service_arn}/${var.prefix}-*"]
  }

  statement {
    sid       = "DescribeTaskDefinitions"
    actions   = ["ecs:DescribeTaskDefinition"]
    resources = ["*"]
  }

  # Read-only calls whose IAM check doesn't support narrower resources.
  statement {
    sid = "ReadOnlyLookups"
    actions = [
      "ec2:DescribeSubnets",
      "ec2:DescribeSecurityGroups",
      "ec2:DescribeVpcs",
      "logs:DescribeLogGroups",
    ]
    resources = ["*"]
  }

  statement {
    sid     = "PassOnlyTeamRoles"
    actions = ["iam:PassRole"]
    resources = [
      aws_iam_role.task_execution.arn,
      aws_iam_role.express_infrastructure.arn,
    ]
  }

  statement {
    sid = "OwnLogs"
    actions = [
      "logs:CreateLogGroup",
      "logs:PutRetentionPolicy",
      "logs:TagResource",
      "logs:FilterLogEvents",
      "logs:GetLogEvents",
    ]
    resources = ["${local.log_group_arn}/*"]
  }

  statement {
    sid       = "ReadLaunchpadParams"
    actions   = ["ssm:GetParameter"]
    resources = ["${local.ssm_arn}/*"]
  }

  statement {
    sid       = "RecordLastImage"
    actions   = ["ssm:PutParameter"]
    resources = ["${local.ssm_arn}/*/last-image"]
  }

  statement {
    sid       = "CheckDatabaseExists"
    actions   = ["secretsmanager:DescribeSecret"]
    resources = ["${local.secret_arn}/*"]
  }

  # The only way a deploy gets a database: the function checks the repo's GitHub token itself.
  statement {
    sid       = "InvokeDbProvisioner"
    actions   = ["lambda:InvokeFunction"]
    resources = [aws_lambda_function.db_provisioner.arn]
  }

  # Never the scoreboard's own service (only the scoreboard deploy touches it).
  statement {
    sid       = "NeverTheScoreboard"
    effect    = "Deny"
    actions   = ["ecs:*"]
    resources = ["${local.service_arn}/${var.prefix}-scoreboard"]
  }

  # Command overrides on RunTask could aim db-admin at another team (analysis finding S2).
  statement {
    sid       = "NeverRunTasks"
    effect    = "Deny"
    actions   = ["ecs:RunTask", "ecs:StartTask"]
    resources = ["*"]
  }
}

resource "aws_iam_role_policy" "team_deploy" {
  name   = "${local.name}-team-deploy"
  role   = aws_iam_role.team_deploy.id
  policy = data.aws_iam_policy_document.team_deploy.json
}
