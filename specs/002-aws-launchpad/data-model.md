# Data Model: AWS Launchpad

**Feature**: `002-aws-launchpad` · **Date**: 2026-11-28

The Launchpad has no database of its own. Its "data" is a set of **named, tagged AWS and GitHub
resources** plus a few parameters. Everything is keyed by two event settings, so a future
hackathon only changes these two values (Constitution VI):

| Setting | 2026 value | Used for |
|---|---|---|
| `prefix` | `xmas26` | repo names, AWS resource names, SSM/Secrets paths |
| `eventTag` | `app=devconnect-hackathon-2026` | the one tag on every AWS resource; teardown and cost tracking |

`<team>` below is the team **slug** from the scoreboard (lowercase, hyphens, unique, max 40 chars).

## Entities

### Event Landing Zone (Terraform `infra/landing-zone`)

| Field | Value / rule |
|---|---|
| region | `ca-central-1` (fallback `us-west-2`, see research R1) |
| vpc | the region's default VPC |
| appsSecurityGroup | `launchpad-<prefix>-apps`: egress all, no ingress except from the shared ALB, which Express manages |
| database | RDS `launchpad-<prefix>-db`, Postgres 17, `db.t4g.micro`, 20 GB, not public, SG ingress 5432 from `appsSecurityGroup` only, master secret in Secrets Manager |
| roles | `…-team-deploy` (OIDC), `…-task-execution`, `…-express-infrastructure`, `…-scoreboard-task`, `…-organizer` (bootstrap) |
| dbAdminTask | ECS task definition `launchpad-<prefix>-db-admin` |
| pausedImage | ECR `launchpad/<prefix>/paused:latest` (the "paused by hosts" placeholder) |
| budgets | $25 / $50 / $100 monthly, email to the organizer |
| tags | `eventTag` on everything taggable |

### Team Repo (GitHub)

| Field | Rule |
|---|---|
| name | `Celebration-Dev-Connect/<prefix>-<team>`; the OIDC trust only accepts this pattern |
| source | created from template repo `Celebration-Dev-Connect/launchpad-template` |
| members | scoreboard team members who have a GitHub username → `push` permission (FR-012) |
| required files | `.github/workflows/deploy.yml`, `launchpad`, `.launchpad/manifest.json`, `AGENTS.md`; missing → deploy fails with a "restore from template" message (FR-012b) |
| starter | one of `node`, `python`, `byo` after `launchpad init`, recorded in `.launchpad/manifest.json` |
| app secrets | GitHub repo secrets named `APP_*` → app env vars of the same name without the prefix (FR-007) |

Test repos use `<prefix>-test-<random>`. The smoke test creates and deletes them (FR-017/018).

### Team App (ECS Express service)

| Field | Rule |
|---|---|
| serviceName | `<prefix>-<team>` (stable, so the URL stays the same) |
| url | `https://<serviceName>.ecs.<region>.on.aws/` from `ingressPaths[].endpoint` |
| image | `<account>.dkr.ecr.<region>.amazonaws.com/<prefix>/<team>:<git-sha>` |
| size | cpu 256, memory 512, min 1 / max 1 tasks |
| network | default VPC public subnets, `appsSecurityGroup` |
| env | `PORT=8080`, `APP_*`-derived vars |
| secrets | `DATABASE_URL` ← Secrets Manager `launchpad/<prefix>/<team>/database-url` |
| logs | CloudWatch group `/launchpad/<prefix>/<team>`, 7-day retention, stream prefix `app` |

**States** (derived from Express status + SSM flags):

```text
not-deployed ──deploy──▶ deploying ──healthy──▶ running ──deploy──▶ deploying
                              │                     │
                              └──unhealthy──▶ failed (last logs shown; previous revision keeps serving)
running ──take offline──▶ held (paused image, held=true) ──bring back──▶ deploying (last-image)
held ──team deploy──▶ held (refused: "held offline by the hosts")
any ──teardown──▶ gone
```

### Team Database

| Field | Rule |
|---|---|
| database | `<prefix>_<team_with_underscores>` on the shared RDS instance |
| login | same name as the database, random 32-char password, `CONNECT` only on its own database, owns its own `public` schema, no access to other databases (`REVOKE CONNECT … FROM PUBLIC` on every team database) |
| connectionString | Secrets Manager `launchpad/<prefix>/<team>/database-url` (`postgres://…?sslmode=require`) |
| lifecycle | `create` (`create-repos` or `db create`; deploys never create databases), `reset` (drop + recreate, host button), `drop` (teardown) |

The scoreboard has its own database `<prefix>_scoreboard` with the same isolation rules.

### Hold Flags and Last Image (SSM Parameter Store)

| Parameter | Meaning |
|---|---|
| `/launchpad/<prefix>/<team>/held` | `true` while hosts have the app offline |
| `/launchpad/<prefix>/<team>/last-image` | the last image the team deployed (used by "Bring back") |
| `/launchpad/<prefix>/closed` | `true` after teardown starts; deploys print the friendly "Launchpad is closed" message (FR-009c) |

### Scoreboard People and Teams (consumed, owned by spec 001)

The Launchpad reads and writes these through the scoreboard admin API
([contracts/scoreboard-integration.md](contracts/scoreboard-integration.md)): Person (`id`,
`displayName`, `githubUsername?`, `githubStatus`), Team (`id`, `slug`, `name`, `memberIds`,
`repoUrl?`, `appUrl?`).

**`githubStatus` transitions** (written by `launchpad-admin invite`):

```text
none ──username entered (scoreboard)──▶ entered ──invite sent──▶ invited ──accepted──▶ in-org
entered ──username not found──▶ not-found ──username fixed──▶ entered
```

## Validation rules

- Team slug: `^[a-z0-9]([a-z0-9-]{0,38}[a-z0-9])?$`, unique. The repo, service, and database names
  derive from it. `test-*` slugs are reserved for the smoke test.
- `APP_*` secret names: `^APP_[A-Z0-9_]{1,60}$`. `APP_DATABASE_URL` and `APP_PORT` are rejected
  (reserved).
- An image tag is always the full git SHA of the deployed commit.
- Every AWS resource created by any Launchpad code MUST carry `eventTag`. The smoke test checks it.
