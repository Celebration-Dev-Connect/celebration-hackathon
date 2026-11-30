# Contract: AWS IAM roles

All roles are created by Terraform, tagged with the event tag, and deleted by teardown. Names use
`launchpad-<prefix>-…`. "Scoped" means resource ARNs are limited to `<prefix>`-named resources or
`launchpad/<prefix>/` paths.

| Role | Trusted by | Allowed (scoped) | Never allowed |
|---|---|---|---|
| `team-deploy` | GitHub OIDC, `sub` like `repo:Celebration-Dev-Connect/<prefix>-*:*` (or the org's custom subject prefix), audience `sts.amazonaws.com` | ECR push and create repo `<prefix>/*` (tag on create required); Express create, update, and describe for `<prefix>-*` services, excluding `<prefix>-scoreboard`; `iam:PassRole` for `task-execution` and `express-infrastructure` only; `logs:CreateLogGroup`, `PutRetentionPolicy`, `FilterLogEvents` on `/launchpad/<prefix>/*`; `ssm:GetParameter` on `/launchpad/<prefix>/*`, `ssm:PutParameter` on `…/last-image`; `secretsmanager:DescribeSecret` on `launchpad/<prefix>/*`; `lambda:InvokeFunction` on `launchpad-<prefix>-db-provisioner` only (FR-013a) | Reading secret values, IAM changes, deleting anything, touching the scoreboard, RDS admin, **`ecs:RunTask` of any kind** (otherwise command overrides could run `db-admin` against another team) |
| `task-execution` (team apps) | `ecs-tasks.amazonaws.com` | `AmazonECSTaskExecutionRolePolicy`, `secretsmanager:GetSecretValue` on `launchpad/<prefix>/*/database-url` only (to inject `DATABASE_URL`) | Any secret under `launchpad/<prefix>/scoreboard/*` (explicit deny), the RDS master secret |
| `scoreboard-execution` | `ecs-tasks.amazonaws.com` | `AmazonECSTaskExecutionRolePolicy`, `secretsmanager:GetSecretValue` on `launchpad/<prefix>/scoreboard/*` only | Team secrets; cannot be passed by `team-deploy` |
| `express-infrastructure` | `ecs.amazonaws.com` | `AmazonECSInfrastructureRoleforExpressGatewayServices` | — |
| `db-admin-task` | `ecs-tasks.amazonaws.com` | read the RDS master secret; create, update, and delete secrets at `launchpad/<prefix>/*/database-url` | Anything outside those secrets |
| `db-provisioner` (Lambda, R13) | `lambda.amazonaws.com` | `ecs:RunTask` on the `db-admin` task definition only (condition `ecs:cluster` = the event cluster); `ecs:DescribeTasks` in that cluster; `iam:PassRole` for `task-execution` and `db-admin-task` with `iam:PassedToService` = `ecs-tasks.amazonaws.com`; `secretsmanager:DescribeSecret` on `launchpad/<prefix>/*/database-url*`; write its own log group | Reading any secret value, the RDS master secret, other task definitions, anything outside the event |
| `scoreboard-task` | `ecs-tasks.amazonaws.com` | exactly the list in [scoreboard-integration.md §3](scoreboard-integration.md) | Everything else |
| `organizer` | GitHub OIDC for `repo:Celebration-Dev-Connect/celebration-hackathon:environment:production` | Terraform apply/destroy of the landing zone, plus deleting tagged `<prefix>` resources (teardown button) | Resources without the event tag, except the Terraform state bucket (read and write) |

Chase's own admin credentials are used only from his laptop (`setup`, and `teardown` from the
command line), never stored in GitHub.
