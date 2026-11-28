# Roles assumed by ECS on behalf of apps. See specs/002-aws-launchpad/contracts/aws-iam.md.

locals {
  secret_arn = "arn:aws:secretsmanager:${var.region}:${local.account_id}:secret:launchpad/${var.prefix}"
}

data "aws_iam_policy_document" "ecs_tasks_trust" {
  statement {
    actions = ["sts:AssumeRole"]
    principals {
      type        = "Service"
      identifiers = ["ecs-tasks.amazonaws.com"]
    }
  }
}

# --- Team apps: pull images, write logs, read ONLY team database URLs ------------------

resource "aws_iam_role" "task_execution" {
  name               = "${local.name}-task-execution"
  assume_role_policy = data.aws_iam_policy_document.ecs_tasks_trust.json
}

resource "aws_iam_role_policy_attachment" "task_execution_managed" {
  role       = aws_iam_role.task_execution.name
  policy_arn = "arn:aws:iam::aws:policy/service-role/AmazonECSTaskExecutionRolePolicy"
}

data "aws_iam_policy_document" "task_execution_secrets" {
  statement {
    sid       = "TeamDatabaseUrls"
    actions   = ["secretsmanager:GetSecretValue"]
    resources = ["${local.secret_arn}/*/database-url-*"]
  }

  # The */database-url pattern would also match the scoreboard's; never let team apps read it,
  # or the scoreboard passcode (analysis finding S1).
  statement {
    sid       = "NeverScoreboardSecrets"
    effect    = "Deny"
    actions   = ["secretsmanager:*"]
    resources = ["${local.secret_arn}/scoreboard/*"]
  }
}

resource "aws_iam_role_policy" "task_execution_secrets" {
  name   = "${local.name}-task-execution-secrets"
  role   = aws_iam_role.task_execution.id
  policy = data.aws_iam_policy_document.task_execution_secrets.json
}

# --- Scoreboard: its own execution role, the only one that can read scoreboard secrets ---

resource "aws_iam_role" "scoreboard_execution" {
  name               = "${local.name}-scoreboard-execution"
  assume_role_policy = data.aws_iam_policy_document.ecs_tasks_trust.json
}

resource "aws_iam_role_policy_attachment" "scoreboard_execution_managed" {
  role       = aws_iam_role.scoreboard_execution.name
  policy_arn = "arn:aws:iam::aws:policy/service-role/AmazonECSTaskExecutionRolePolicy"
}

data "aws_iam_policy_document" "scoreboard_execution_secrets" {
  statement {
    sid       = "ScoreboardSecretsOnly"
    actions   = ["secretsmanager:GetSecretValue"]
    resources = ["${local.secret_arn}/scoreboard/*"]
  }
}

resource "aws_iam_role_policy" "scoreboard_execution_secrets" {
  name   = "${local.name}-scoreboard-execution-secrets"
  role   = aws_iam_role.scoreboard_execution.id
  policy = data.aws_iam_policy_document.scoreboard_execution_secrets.json
}

# --- Express Mode infrastructure role (manages the shared ALB, target groups, scaling) ---

data "aws_iam_policy_document" "ecs_trust" {
  statement {
    actions = ["sts:AssumeRole"]
    principals {
      type        = "Service"
      identifiers = ["ecs.amazonaws.com"]
    }
  }
}

resource "aws_iam_role" "express_infrastructure" {
  name               = "${local.name}-express-infrastructure"
  assume_role_policy = data.aws_iam_policy_document.ecs_trust.json
}

resource "aws_iam_role_policy_attachment" "express_infrastructure_managed" {
  role       = aws_iam_role.express_infrastructure.name
  policy_arn = "arn:aws:iam::aws:policy/service-role/AmazonECSInfrastructureRoleforExpressGatewayServices"
}
