# The scoreboard's task role: exactly the Launchpad panel's needs (contracts/scoreboard-integration.md
# §3): see team apps, restart, take offline / bring back, reset a database, read logs. Nothing else,
# and never its own service.

resource "aws_iam_role" "scoreboard_task" {
  name               = "${local.name}-scoreboard-task"
  assume_role_policy = data.aws_iam_policy_document.ecs_tasks_trust.json
}

data "aws_iam_policy_document" "scoreboard_task" {
  statement {
    sid = "SeeTeamApps"
    actions = [
      "ecs:DescribeExpressGatewayService",
      "ecs:DescribeServices",
    ]
    resources = ["${local.service_arn}/${var.prefix}-*"]
  }

  statement {
    sid       = "ListServices"
    actions   = ["ecs:ListServices"]
    resources = ["*"]
    condition {
      test     = "ArnEquals"
      variable = "ecs:cluster"
      values   = [aws_ecs_cluster.launchpad.arn]
    }
  }

  statement {
    sid       = "RestartAndTakeOffline"
    actions   = ["ecs:UpdateService", "ecs:UpdateExpressGatewayService"]
    resources = ["${local.service_arn}/${var.prefix}-*"]
  }

  # Swapping in the paused image (or back) registers a new task definition revision.
  statement {
    sid       = "TaskDefinitionsForSwaps"
    actions   = ["ecs:RegisterTaskDefinition", "ecs:TagResource", "ecs:DescribeTaskDefinition"]
    resources = ["*"]
  }

  statement {
    sid       = "PassOnlyTeamRoles"
    actions   = ["iam:PassRole"]
    resources = [aws_iam_role.task_execution.arn, aws_iam_role.db_admin_task.arn]
  }

  statement {
    sid       = "HeldAndLastImage"
    actions   = ["ssm:GetParameter", "ssm:PutParameter"]
    resources = ["${local.ssm_arn}/*/held", "${local.ssm_arn}/*/last-image"]
  }

  statement {
    sid       = "ResetDatabaseWithDbAdminOnly"
    actions   = ["ecs:RunTask"]
    resources = ["arn:aws:ecs:${var.region}:${local.account_id}:task-definition/${aws_ecs_task_definition.db_admin.family}:*"]
  }

  statement {
    sid       = "WatchDbAdminRuns"
    actions   = ["ecs:DescribeTasks"]
    resources = ["*"]
    condition {
      test     = "ArnEquals"
      variable = "ecs:cluster"
      values   = [aws_ecs_cluster.launchpad.arn]
    }
  }

  statement {
    sid       = "ReadTeamLogs"
    actions   = ["logs:FilterLogEvents", "logs:GetLogEvents", "logs:DescribeLogStreams"]
    resources = ["${local.log_group_arn}/*"]
  }

  statement {
    sid       = "NeverReadScoreboardLogs"
    effect    = "Deny"
    actions   = ["logs:FilterLogEvents", "logs:GetLogEvents", "logs:DescribeLogStreams"]
    resources = ["${local.log_group_arn}/scoreboard", "${local.log_group_arn}/scoreboard:*"]
  }

  statement {
    sid       = "NeverItself"
    effect    = "Deny"
    actions   = ["ecs:*"]
    resources = ["${local.service_arn}/${var.prefix}-scoreboard"]
  }
}

resource "aws_iam_role_policy" "scoreboard_task" {
  name   = "${local.name}-scoreboard-task"
  role   = aws_iam_role.scoreboard_task.id
  policy = data.aws_iam_policy_document.scoreboard_task.json
}
