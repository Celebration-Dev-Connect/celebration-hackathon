# Implementation Plan: AWS Launchpad: One-Day Container Deploy Kit

**Branch**: `002-aws-launchpad` | **Date**: 2026-11-28 (amended 2026-11-30: automatic database provisioning) | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/002-aws-launchpad/spec.md`

## Summary

Teams deploy one container each to **Amazon ECS Express Mode**, from a GitHub Actions workflow they
start by hand (the *Run workflow* button, `./launchpad deploy`, or any coding agent). The workflow
gets **short-lived AWS credentials through GitHub OIDC**, so no keys ever reach participants. It
builds the image on the runner, pushes it to ECR, and creates or updates the team's Express service,
which gets a stable, Express-generated `https://xm-<id>.ecs.<region>.on.aws` URL behind one shared load
balancer. Each team has its own database on one shared private RDS Postgres. A one-off `db-admin`
ECS task creates and resets team databases from inside the VPC, and `DATABASE_URL` is injected from
Secrets Manager. A team's **first deploy creates its database automatically** (FR-013a): when the
secret is missing, the workflow hands a GitHub OIDC ID token to a small `db-provisioner` Lambda,
which verifies it, takes the team from the token's `repository` claim, and runs `db-admin
provision <team>` (create-only) with a command it builds itself. Team repos still can't run tasks
(research R13).

Chase runs everything else through one organizer CLI, `launchpad-admin`: setup, publishing the
template, org invites, repo creation from the scoreboard's people and teams, status, a full
real-path smoke test, and teardown. Teardown also has a confirm-guarded button in GitHub Actions.
The scoreboard gets a narrowly scoped role for its Launchpad panel (restart, take offline/bring
back, reset database, read logs).

Details: [research.md](research.md) · [data-model.md](data-model.md) · [contracts/](contracts/) ·
[quickstart.md](quickstart.md)

## Technical Context

**Language/Version**: Terraform ≥ 1.10 (HCL); Node 24 + TypeScript (organizer CLI, `db-admin`, Node
starter); POSIX `sh` (team `launchpad` command); Python 3.12 (Python starter only); GitHub Actions YAML

**Primary Dependencies**: AWS (ECS Express Mode on Fargate, ECR, RDS PostgreSQL 17, Secrets Manager,
SSM Parameter Store, CloudWatch Logs, IAM + GitHub OIDC, Budgets, Lambda for `db-provisioner` only); `gh` CLI; AWS SDK for JavaScript
v3; Node starter: Express 5, Drizzle ORM (`node-postgres` / `pglite`), Vitest; Python starter:
FastAPI, Jinja2, SQLAlchemy 2, psycopg 3, pytest

**Storage**: One shared RDS Postgres 17 (`db.t4g.micro`, private) with a database and login per team
plus the scoreboard. Starters fall back to PGlite (Node) or SQLite (Python) locally. Terraform state
in S3.

**Testing**: Vitest unit tests for `launchpad-admin` (with `gh`/`aws` mocked) and for the
`launchpad` script (run in temp git repos); `terraform fmt -check` + `validate`; `shellcheck`;
starter tests (Vitest / pytest); **the real-path smoke test** (`launchpad-admin smoke-test`) against
real AWS is the acceptance gate

**Target Platform**: AWS account in `ca-central-1` (fallback `us-west-2`); GitHub org
`Celebration-Dev-Connect`; participant laptops on macOS, Windows (Git Bash), or Linux with only git
(plus Node or Python for local dev)

**Project Type**: Infrastructure + CLI tooling + a template repository with starter web apps

**Performance Goals**: First deploy to a live URL in < 10 min from a fresh repo (SC-001); redeploy
< 5 min (SC-002); smoke test < 15 min (SC-007)

**Constraints**: No AWS keys to participants (SC-003); deploys only start manually (FR-006); the
database is never internet-reachable; team deploys never run tasks or see the database admin
credential, and automatic provisioning adds ≤ 2 min to a first deploy (FR-013a); everything tagged and removable by one teardown (SC-004); cost
under $25 for event day and ~$3–4/day after (SC-005); nothing requires AI (FR-011b)

**Scale/Scope**: ~5 teams + scoreboard + smoke test ≈ 7 services (one shared ALB, under the
25-service limit); ~15 participants; 1 day live, plus until Chase tears it down

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-checked after Phase 1 design.*

| Principle | How this plan complies | Status |
|---|---|---|
| I. Community Over Code | Hand-coded and localhost teams stay fully eligible; pairing replaces GitHub where needed; deploy errors are friendly and say what to do | ✅ |
| II. Keep It Stupid Simple | No accounts or RBAC for participants; one deploy path; one organizer CLI; one shared database server; repo-scoped OIDC instead of key management. Automatic provisioning adds one on-demand Lambda (no always-on service, no queue), reusing `db-admin` | ✅ with justified extras (see Complexity Tracking) |
| III. Humans Verify, Software Celebrates | No automatic milestone detection; the Launchpad only deploys | ✅ |
| IV. Disposable By Design | One event tag, one region, no participant keys, one confirm-guarded teardown that never touches GitHub, verified-empty check | ✅ |
| V. Own Stack + Own AI, Paved Road | One contract (Dockerfile on `$PORT`); Node, Python, and BYO starters; tool-neutral `AGENTS.md` with pointer files only; every step has a manual path | ✅ |
| VI. Theme Is a Costume | `prefix` and `eventTag` are the only event-specific settings; names like "Follow the Star" live only in handout wording and starter hello pages | ✅ |
| VII. Two Hosts Can Run It | Scoreboard panel actions for either host; Caleb never needs AWS access; teardown is one button | ✅ |
| Build Constraints (RIZN stack) | Organizer tooling and Node starter use Node 24 + TypeScript; Terraform + GitHub OIDC as in RIZN; the Python starter is a participant option, not our software | ✅ (Python noted below) |
| Development Workflow | Tasks will be one commit each with Conventional Commits (scopes `launchpad`, `infra`) | ✅ |

**Post-design re-check (after Phase 1, and again after the 2026-11-30 amendment)**: still passes.
The provisioner is on-demand, tagged, removed by teardown, and keeps participants on short-lived
OIDC credentials only (IV). The design added no services beyond those
in Complexity Tracking. Teardown, tagging, and the no-keys rule are covered by smoke-test and
quickstart checks.

## Project Structure

### Documentation (this feature)

```text
specs/002-aws-launchpad/
├── plan.md              # This file
├── research.md          # Phase 0
├── data-model.md        # Phase 1
├── quickstart.md        # Phase 1
├── contracts/           # Phase 1: team-cli, deploy-workflow, admin-cli, scoreboard-integration, aws-iam, db-provisioner
└── tasks.md             # Phase 2 (/speckit-tasks)
```

### Source Code (repository root)

```text
infra/
├── bootstrap/              # Terraform: S3 state, GitHub OIDC provider, organizer role (run once)
├── landing-zone/           # Terraform: apps SG, RDS, IAM roles, db-admin task def, paused repo, budgets
├── db-admin/               # Node/TS one-off task: create | provision | reset | drop | size <team>
│   ├── src/
│   ├── tests/
│   └── Dockerfile
├── db-provisioner/         # Lambda (Node 24, plain ESM + JSDoc, no build step): verify token → run db-admin provision
│   ├── index.mjs
│   └── tests/
└── paused/                 # Tiny static "paused by the hosts" image
    └── Dockerfile

tools/launchpad-admin/      # Organizer CLI (Node 24 + TS, run with tsx)
├── event.json              # prefix, eventTag, region, org, scoreboardUrl (no secrets)
├── src/
│   ├── commands/           # setup, publish-template, invite, create-repos, db, status, smoke-test, teardown
│   ├── lib/                # gh.ts, aws.ts, scoreboard.ts, naming.ts, output.ts
│   └── index.ts
└── tests/                  # unit tests with gh/aws/scoreboard mocked

launchpad/template/         # Source of the Celebration-Dev-Connect/launchpad-template repo
├── launchpad               # POSIX sh: init | dev | test | deploy | status | logs
├── .launchpad/manifest.json
├── .github/workflows/deploy.yml
├── .github/copilot-instructions.md   # pointer to AGENTS.md only
├── AGENTS.md               # the single source of agent instructions
├── CLAUDE.md               # "@AGENTS.md" only
├── QUICKSTART.md           # the participant handout (every step by hand)
├── starters/
│   ├── node/               # Express 5 + Drizzle (pg / PGlite) + Vitest + Dockerfile
│   ├── python/             # FastAPI + SQLAlchemy (psycopg / SQLite) + pytest + Dockerfile
│   └── byo/                # commented sample Dockerfile + test.sh stub
└── tests/                  # tests for the launchpad script (run in temp repos)

.github/workflows/
├── ci.yml                  # fmt/validate, shellcheck, unit tests, starter tests
└── teardown.yml            # manual teardown button (confirm input, production environment)
```

**Structure Decision**: All Launchpad source lives in this repo, next to its specs. The template
the teams use is a **published copy** of `launchpad/template/`, pushed by `launchpad-admin
publish-template`, so one PR changes both the docs and the kit. Infrastructure is split into a
run-once `bootstrap` and a disposable `landing-zone`, so teardown can destroy the latter cleanly.

## Complexity Tracking

| Addition | Why needed | Simpler alternative rejected because |
|---|---|---|
| Shared RDS instead of a database in each app's own Compose stack | Team apps and the hosted scoreboard need data that survives redeploys (FR-013/014); containers lose local files | SQLite in containers loses data on every deploy; a database per team costs ~5× more |
| `db-admin` one-off ECS task | The database is private (FR-008c), so creating and resetting databases must run inside the VPC | A public database is rejected for safety; a Lambda adds another runtime and packaging |
| Two Terraform stacks (`bootstrap` + `landing-zone`) | The teardown button needs remote state and an organizer role that outlives the landing zone | One stack would delete its own state bucket and role mid-teardown |
| Python starter (outside the RIZN stack) | Constitution V promises a paved road for non-JavaScript teams; it's participant code, not organizer software | Node-only would push Python teams off the paved road |
| `db-provisioner` Lambda (amendment 2026-11-30) | FR-013a: the first deploy must create its own database with no host, but team repos must never run tasks or hold the admin credential (IAM can't restrict `RunTask` overrides) | Letting deploys run a create-only task (overrides could aim it anywhere or leak the master secret); a scoreboard reconciler (widens FR-008a, doesn't work on the laptop backup or for smoke tests); a VPC Lambda talking to Postgres (needs a ~$15/month endpoint and duplicates `db-admin`) |
| Placeholder "paused" image | Taking an app offline must be reliable and keep the URL friendly (FR-008a/b) | Scale-to-zero isn't confirmed for Express Mode; deleting the service loses the URL |
