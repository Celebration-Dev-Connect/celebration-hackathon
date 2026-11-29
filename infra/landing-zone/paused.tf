# The "paused by the hosts" placeholder image. setup builds and pushes it.
resource "aws_ecr_repository" "paused" {
  name                 = "launchpad/${var.prefix}/paused"
  image_tag_mutability = "MUTABLE"
  force_delete         = true
}
