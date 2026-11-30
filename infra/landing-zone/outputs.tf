output "cluster" {
  description = "ECS cluster holding every team app and the scoreboard."
  value       = aws_ecs_cluster.launchpad.name
}

output "subnets" {
  description = "Default-VPC subnets for Express services (comma-separated)."
  value       = join(",", data.aws_subnets.default.ids)
}

output "apps_sg_id" {
  description = "Security group for every Launchpad app."
  value       = aws_security_group.apps.id
}

output "task_execution_role_arn" {
  description = "Execution role for team apps (team database URLs only)."
  value       = aws_iam_role.task_execution.arn
}

output "scoreboard_execution_role_arn" {
  description = "Execution role for the scoreboard (scoreboard secrets only)."
  value       = aws_iam_role.scoreboard_execution.arn
}

output "express_infrastructure_role_arn" {
  description = "Infrastructure role Express Mode uses to manage load balancing and scaling."
  value       = aws_iam_role.express_infrastructure.arn
}

output "team_deploy_role_arn" {
  description = "Role team Deploy workflows assume (org variable LAUNCHPAD_ROLE_ARN)."
  value       = aws_iam_role.team_deploy.arn
}

output "db_endpoint" {
  description = "Shared Postgres host (private; reachable only from Launchpad containers)."
  value       = aws_db_instance.launchpad.address
}

output "db_master_secret_arn" {
  description = "Secrets Manager secret holding the master login (read only by the db-admin task)."
  value       = aws_db_instance.launchpad.master_user_secret[0].secret_arn
}

output "db_admin_repo_url" {
  description = "ECR repository for the db-admin image (setup builds and pushes it)."
  value       = aws_ecr_repository.db_admin.repository_url
}

output "db_admin_task_definition" {
  description = "Task definition family for db-admin one-off runs."
  value       = aws_ecs_task_definition.db_admin.family
}

output "db_admin_log_group" {
  description = "Where db-admin runs write their output."
  value       = aws_cloudwatch_log_group.db_admin.name
}

output "paused_repo_url" {
  description = "ECR repository for the paused placeholder image."
  value       = aws_ecr_repository.paused.repository_url
}

output "scoreboard_task_role_arn" {
  description = "Task role for the scoreboard (spec 001): the Launchpad panel's limited permissions."
  value       = aws_iam_role.scoreboard_task.arn
}

output "scoreboard_repo_url" {
  description = "ECR repository for the scoreboard image (deploy-scoreboard pushes here)."
  value       = aws_ecr_repository.scoreboard.repository_url
}

output "db_provisioner_function" {
  description = "Function team deploys invoke to create their database on the first deploy."
  value       = aws_lambda_function.db_provisioner.function_name
}
