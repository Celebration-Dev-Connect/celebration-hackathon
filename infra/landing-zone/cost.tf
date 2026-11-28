# Event-wide switches and cost guardrails.

# Deploys check this first; teardown sets it to "true" before deleting anything (FR-009c).
resource "aws_ssm_parameter" "closed" {
  name  = "/launchpad/${var.prefix}/closed"
  type  = "String"
  value = "false"

  # Teardown flips it outside Terraform; don't fight that.
  lifecycle {
    ignore_changes = [value]
  }
}

# Budgets are deferred: this is a linked account, so Budgets must be enabled from the payer
# account first (research R0/R12). Set enable_budgets = true and re-run setup when ready.
resource "aws_budgets_budget" "event" {
  count        = var.enable_budgets ? 1 : 0
  name         = "${local.name}-monthly"
  budget_type  = "COST"
  limit_amount = "100"
  limit_unit   = "USD"
  time_unit    = "MONTHLY"

  cost_filter {
    name   = "TagKeyValue"
    values = [format("user:%s$%s", var.event_tag.key, var.event_tag.value)]
  }

  dynamic "notification" {
    for_each = [25, 50, 100]
    content {
      comparison_operator        = "GREATER_THAN"
      threshold                  = notification.value
      threshold_type             = "ABSOLUTE_VALUE"
      notification_type          = "ACTUAL"
      subscriber_email_addresses = [var.organizer_email]
    }
  }

  lifecycle {
    precondition {
      condition     = var.organizer_email != ""
      error_message = "Set organizer_email when enable_budgets = true."
    }
  }
}

resource "aws_ce_cost_allocation_tag" "event" {
  count   = var.enable_budgets ? 1 : 0
  tag_key = var.event_tag.key
  status  = "Active"
}
