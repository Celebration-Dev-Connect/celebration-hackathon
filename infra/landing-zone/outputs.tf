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
