output "state_bucket" {
  description = "S3 bucket holding the landing zone's Terraform state."
  value       = aws_s3_bucket.state.bucket
}

output "oidc_provider_arn" {
  description = "GitHub Actions OIDC provider (existing or created)."
  value       = local.oidc_arn
}

output "organizer_role_arn" {
  description = "Role the teardown button assumes. Set as the production environment's LAUNCHPAD_ORGANIZER_ROLE_ARN."
  value       = aws_iam_role.organizer.arn
}
