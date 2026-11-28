# Run once from the organizer's laptop with admin AWS credentials.
# Creates the Terraform state bucket for the landing zone and the organizer role that the
# teardown button (GitHub Actions, production environment) assumes through OIDC.
# This directory's own state stays local (*.tfstate is gitignored) and holds no secrets.

terraform {
  required_version = ">= 1.10"
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.0"
    }
  }
}

provider "aws" {
  region = var.region
  default_tags {
    tags = { (var.event_tag.key) = var.event_tag.value }
  }
}

data "aws_caller_identity" "current" {}

locals {
  name         = "launchpad-${var.prefix}"
  state_bucket = "${local.name}-tfstate-${data.aws_caller_identity.current.account_id}"
  oidc_url     = "https://token.actions.githubusercontent.com"
  oidc_arn = (var.create_oidc_provider
    ? aws_iam_openid_connect_provider.github[0].arn
  : data.aws_iam_openid_connect_provider.github[0].arn)
  repo_subject = (var.github_sub_prefix != ""
    ? var.github_sub_prefix
  : "repo:${var.github_org}/${var.organizer_repo}")
}

# --- Terraform state for the landing zone ------------------------------------

resource "aws_s3_bucket" "state" {
  bucket = local.state_bucket
}

resource "aws_s3_bucket_versioning" "state" {
  bucket = aws_s3_bucket.state.id
  versioning_configuration {
    status = "Enabled"
  }
}

resource "aws_s3_bucket_server_side_encryption_configuration" "state" {
  bucket = aws_s3_bucket.state.id
  rule {
    apply_server_side_encryption_by_default {
      sse_algorithm = "AES256"
    }
  }
}

resource "aws_s3_bucket_public_access_block" "state" {
  bucket                  = aws_s3_bucket.state.id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

# --- GitHub Actions OIDC -----------------------------------------------------

# An account holds only one provider per URL. This account already has one (from RIZN).
resource "aws_iam_openid_connect_provider" "github" {
  count          = var.create_oidc_provider ? 1 : 0
  url            = local.oidc_url
  client_id_list = ["sts.amazonaws.com"]
}

data "aws_iam_openid_connect_provider" "github" {
  count = var.create_oidc_provider ? 0 : 1
  url   = local.oidc_url
}
