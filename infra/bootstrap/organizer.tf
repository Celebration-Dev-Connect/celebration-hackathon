# The organizer role: assumed only by this repo's workflows running in the protected
# "production" environment (the teardown button). It can manage the landing zone and delete
# Launchpad resources, but is explicitly denied anything tagged as another app (e.g. RIZN).

data "aws_iam_policy_document" "organizer_trust" {
  statement {
    actions = ["sts:AssumeRoleWithWebIdentity"]
    principals {
      type        = "Federated"
      identifiers = [local.oidc_arn]
    }
    condition {
      test     = "StringEquals"
      variable = "token.actions.githubusercontent.com:aud"
      values   = ["sts.amazonaws.com"]
    }
    condition {
      test     = "StringEquals"
      variable = "token.actions.githubusercontent.com:sub"
      values   = [for s in local.repo_subjects : "${s}:environment:production"]
    }
  }
}

resource "aws_iam_role" "organizer" {
  name                 = "${local.name}-organizer"
  assume_role_policy   = data.aws_iam_policy_document.organizer_trust.json
  max_session_duration = 3600
}

# Terraform destroy touches many services whose APIs don't support tag conditions, so the role
# gets PowerUserAccess plus IAM rights limited to launchpad-<prefix>-* names. The explicit deny
# below keeps it away from other apps' tagged resources.
resource "aws_iam_role_policy_attachment" "organizer_power_user" {
  role       = aws_iam_role.organizer.name
  policy_arn = "arn:aws:iam::aws:policy/PowerUserAccess"
}

data "aws_iam_policy_document" "organizer_inline" {
  statement {
    sid     = "ManageLaunchpadIam"
    actions = ["iam:*"]
    resources = [
      "arn:aws:iam::${data.aws_caller_identity.current.account_id}:role/${local.name}-*",
      "arn:aws:iam::${data.aws_caller_identity.current.account_id}:policy/${local.name}-*",
    ]
  }

  statement {
    sid       = "ReadIam"
    actions   = ["iam:Get*", "iam:List*"]
    resources = ["*"]
  }

  statement {
    sid       = "StateBucket"
    actions   = ["s3:GetObject", "s3:PutObject", "s3:DeleteObject", "s3:ListBucket"]
    resources = [aws_s3_bucket.state.arn, "${aws_s3_bucket.state.arn}/*"]
  }

  statement {
    sid       = "NeverTouchOtherApps"
    effect    = "Deny"
    actions   = ["*"]
    resources = ["*"]
    condition {
      test     = "StringNotEqualsIfExists"
      variable = "aws:ResourceTag/${var.event_tag.key}"
      values   = [var.event_tag.value]
    }
    condition {
      test     = "Null"
      variable = "aws:ResourceTag/${var.event_tag.key}"
      values   = ["false"]
    }
  }
}

resource "aws_iam_role_policy" "organizer" {
  name   = "${local.name}-organizer"
  role   = aws_iam_role.organizer.id
  policy = data.aws_iam_policy_document.organizer_inline.json
}
