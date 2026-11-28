variable "region" {
  description = "AWS region (research R0: Express Mode confirmed in ca-central-1)."
  type        = string
  default     = "ca-central-1"
}

variable "prefix" {
  description = "Event prefix used in every name (tools/launchpad-admin/event.json)."
  type        = string
  default     = "xmas26"
}

variable "event_tag" {
  description = "The one tag on every Launchpad resource."
  type        = object({ key = string, value = string })
  default     = { key = "app", value = "devconnect-hackathon-2026" }
}

variable "github_org" {
  description = "GitHub organization whose <prefix>-* repos may deploy."
  type        = string
  default     = "Celebration-Dev-Connect"
}

variable "github_sub_prefix" {
  description = "Custom OIDC subject org prefix (e.g. repo:Org@123). Empty = standard repo:Org format."
  type        = string
  default     = ""
}

variable "enable_budgets" {
  description = "Create budget alerts and cost tracking. Off until Budgets is enabled in the payer account (research R12)."
  type        = bool
  default     = false
}

variable "organizer_email" {
  description = "Email for budget alerts (only used when enable_budgets = true)."
  type        = string
  default     = ""
}
