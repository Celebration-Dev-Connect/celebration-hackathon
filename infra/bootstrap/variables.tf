variable "region" {
  description = "AWS region for the state bucket and the landing zone."
  type        = string
  default     = "ca-central-1"
}

variable "prefix" {
  description = "Event prefix (the only event-specific name; see tools/launchpad-admin/event.json)."
  type        = string
  default     = "xmas26"
}

variable "event_tag" {
  description = "The one tag on every Launchpad resource (teardown and cost tracking use it)."
  type        = object({ key = string, value = string })
  default     = { key = "app", value = "devconnect-hackathon-2026" }
}

variable "github_org" {
  description = "GitHub organization that owns the hackathon repos."
  type        = string
  default     = "Celebration-Dev-Connect"
}

variable "organizer_repo" {
  description = "Repo whose production-environment workflows may assume the organizer role (teardown button)."
  type        = string
  default     = "celebration-hackathon"
}

variable "github_sub_prefix" {
  description = <<-EOT
    OIDC subject prefix if the repo uses GitHub's immutable subject format, e.g.
    repo:Owner@123/repo@456. Leave empty for the standard repo:Owner/repo format.
    Check with: gh api repos/OWNER/REPO/actions/oidc/customization/sub
  EOT
  type        = string
  default     = ""
}

variable "create_oidc_provider" {
  description = "Create the GitHub OIDC provider. False for account 534590243086, which already has one (research R0)."
  type        = bool
  default     = false
}
