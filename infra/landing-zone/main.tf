# The disposable event infrastructure. Created by `launchpad-admin setup`, destroyed by teardown.
# State lives in the bootstrap bucket; setup passes the bucket name with -backend-config.

terraform {
  required_version = ">= 1.10"
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.0"
    }
    archive = {
      source  = "hashicorp/archive"
      version = "~> 2.7"
    }
  }
  backend "s3" {
    key          = "landing-zone/terraform.tfstate"
    use_lockfile = true
  }
}

provider "aws" {
  region = var.region
  default_tags {
    tags = { (var.event_tag.key) = var.event_tag.value }
  }
}

data "aws_caller_identity" "current" {}

data "aws_vpc" "default" {
  default = true
}

data "aws_subnets" "default" {
  filter {
    name   = "vpc-id"
    values = [data.aws_vpc.default.id]
  }
  filter {
    name   = "default-for-az"
    values = ["true"]
  }
}

locals {
  name       = "launchpad-${var.prefix}"
  account_id = data.aws_caller_identity.current.account_id
  arn_prefix = "arn:aws:%s:${var.region}:${data.aws_caller_identity.current.account_id}"
}

# A dedicated cluster keeps team services out of the account's default cluster (RIZN shares the account).
resource "aws_ecs_cluster" "launchpad" {
  name = local.name
}
