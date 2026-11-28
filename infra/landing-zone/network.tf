# Every Express service (team apps and the scoreboard) runs with this security group, so the
# shared database can allow exactly this group and nothing else (FR-008c).
resource "aws_security_group" "apps" {
  name        = "${local.name}-apps"
  description = "Launchpad app containers"
  vpc_id      = data.aws_vpc.default.id
}

# Express Mode's shared load balancer lives in the same VPC and forwards to the container port.
resource "aws_vpc_security_group_ingress_rule" "apps_from_vpc" {
  security_group_id = aws_security_group.apps.id
  description       = "App port from the Express load balancer inside the VPC"
  cidr_ipv4         = data.aws_vpc.default.cidr_block
  ip_protocol       = "tcp"
  from_port         = 8080
  to_port           = 8080
}

# Containers pull images from ECR and reach the internet (APIs teams call) through public IPs.
resource "aws_vpc_security_group_egress_rule" "apps_all" {
  security_group_id = aws_security_group.apps.id
  description       = "All outbound"
  cidr_ipv4         = "0.0.0.0/0"
  ip_protocol       = "-1"
}
