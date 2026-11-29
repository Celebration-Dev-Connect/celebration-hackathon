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
    The organizer repo's immutable OIDC subject prefix (accepted alongside the standard
    repo:Owner/repo form). Check with:
    gh api repos/OWNER/REPO/actions/oidc/customization/sub --jq .sub_claim_prefix
  EOT
  type        = string
  default     = "repo:Celebration-Dev-Connect@331682221/celebration-hackathon@1476021627"
}

variable "create_oidc_provider" {
  description = "Create the GitHub OIDC provider. False for account 534590243086, which already has one (research R0)."
  type        = bool
  default     = false
}
