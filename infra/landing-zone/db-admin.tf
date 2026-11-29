# The db-admin one-off task: the only thing (besides the scoreboard's reset button, which runs this
# same task) that can create, reset, or drop team databases. It runs inside the VPC because the
# database isn't reachable from the internet.

resource "aws_ecr_repository" "db_admin" {
  name                 = "launchpad/${var.prefix}/db-admin"
  image_tag_mutability = "MUTABLE"
  force_delete         = true
}

resource "aws_cloudwatch_log_group" "db_admin" {
  name              = "/launchpad/${var.prefix}/db-admin"
  retention_in_days = 7
}

resource "aws_iam_role" "db_admin_task" {
  name               = "${local.name}-db-admin-task"
  assume_role_policy = data.aws_iam_policy_document.ecs_tasks_trust.json
}

data "aws_iam_policy_document" "db_admin_task" {
  statement {
    sid       = "ReadMasterLogin"
    actions   = ["secretsmanager:GetSecretValue"]
    resources = [aws_db_instance.launchpad.master_user_secret[0].secret_arn]
  }

  statement {
    sid = "ManageTeamDatabaseUrls"
    actions = [
      "secretsmanager:CreateSecret",
      "secretsmanager:PutSecretValue",
      "secretsmanager:GetSecretValue",
      "secretsmanager:DeleteSecret",
      "secretsmanager:DescribeSecret",
      "secretsmanager:TagResource",
    ]
    resources = ["${local.secret_arn}/*/database-url*"]
  }
}

resource "aws_iam_role_policy" "db_admin_task" {
  name   = "${local.name}-db-admin-task"
  role   = aws_iam_role.db_admin_task.id
  policy = data.aws_iam_policy_document.db_admin_task.json
}

resource "aws_ecs_task_definition" "db_admin" {
  family                   = "${local.name}-db-admin"
  requires_compatibilities = ["FARGATE"]
  network_mode             = "awsvpc"
  cpu                      = "256"
  memory                   = "512"
  execution_role_arn       = aws_iam_role.task_execution.arn
  task_role_arn            = aws_iam_role.db_admin_task.arn

  container_definitions = jsonencode([{
    name      = "db-admin"
    image     = "${aws_ecr_repository.db_admin.repository_url}:latest"
    essential = true
    environment = [
      { name = "PREFIX", value = var.prefix },
      { name = "DB_HOST", value = aws_db_instance.launchpad.address },
      { name = "MASTER_SECRET_ARN", value = aws_db_instance.launchpad.master_user_secret[0].secret_arn },
      { name = "EVENT_TAG_KEY", value = var.event_tag.key },
      { name = "EVENT_TAG_VALUE", value = var.event_tag.value },
      { name = "AWS_REGION", value = var.region },
    ]
    logConfiguration = {
      logDriver = "awslogs"
      options = {
        "awslogs-group"         = aws_cloudwatch_log_group.db_admin.name
        "awslogs-region"        = var.region
        "awslogs-stream-prefix" = "db-admin"
      }
    }
  }])
}
