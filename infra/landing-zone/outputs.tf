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
