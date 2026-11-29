# The scoreboard's image repository (spec 001 contracts/deploy.md). Only `deploy-scoreboard`, run by
# an organizer with admin credentials, pushes here; team deploy roles can't (their ECR access is
# scoped to launchpad/<prefix>/<team> repos they create).
resource "aws_ecr_repository" "scoreboard" {
  name                 = "launchpad/${var.prefix}/scoreboard"
  image_tag_mutability = "MUTABLE"
  force_delete         = true
}

resource "aws_ecr_lifecycle_policy" "scoreboard" {
  repository = aws_ecr_repository.scoreboard.name
  policy = jsonencode({
    rules = [{
      rulePriority = 1
      description  = "Keep the last 10 images"
      selection    = { tagStatus = "any", countType = "imageCountMoreThan", countNumber = 10 }
      action       = { type = "expire" }
    }]
  })
}
