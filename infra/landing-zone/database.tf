# The one shared Postgres for every team (and the scoreboard). Private: only containers with the
# apps security group can reach it (FR-008c). Disposable: no final snapshot, no deletion protection.

resource "aws_db_subnet_group" "launchpad" {
  name       = "${local.name}-db"
  subnet_ids = data.aws_subnets.default.ids
}

resource "aws_security_group" "db" {
  name        = "${local.name}-db"
  description = "Launchpad shared Postgres: apps only"
  vpc_id      = data.aws_vpc.default.id
}

resource "aws_vpc_security_group_ingress_rule" "db_from_apps" {
  security_group_id            = aws_security_group.db.id
  description                  = "Postgres from Launchpad app containers only"
  referenced_security_group_id = aws_security_group.apps.id
  ip_protocol                  = "tcp"
  from_port                    = 5432
  to_port                      = 5432
}

resource "aws_db_instance" "launchpad" {
  identifier     = "${local.name}-db"
  engine         = "postgres"
  engine_version = "17"
  instance_class = "db.t4g.micro"

  allocated_storage = 20
  storage_type      = "gp3"
  storage_encrypted = true

  username                    = "launchpad_admin"
  manage_master_user_password = true # password lives in Secrets Manager, never in Terraform

  db_subnet_group_name   = aws_db_subnet_group.launchpad.name
  vpc_security_group_ids = [aws_security_group.db.id]
  publicly_accessible    = false
  multi_az               = false

  backup_retention_period      = 0
  skip_final_snapshot          = true
  deletion_protection          = false
  apply_immediately            = true
  auto_minor_version_upgrade   = true
  performance_insights_enabled = false
}
