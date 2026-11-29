# Research: AWS Launchpad

**Feature**: `002-aws-launchpad` · **Date**: 2026-11-28 · Resolves every unknown in [plan.md](plan.md)'s
Technical Context.

## R0. The AWS account (checked 2026-11-28)

- Account `534590243086`, default region `ca-central-1`, used through the organizer's local `default`
  profile (IAM user in the `Admin` group). It is the **same account as the RIZN app** (tag
  `app=rizn-fear-factor`) and the car show deploy user. The Launchpad's distinct event tag keeps
  teardown from touching them.
- **Express Mode is available in `ca-central-1`**: the API answers (`ClusterNotFoundException` for a
  probe, not `UnsupportedFeatureException`), and the region has a default VPC. The R1 region risk
  is resolved, and no fallback is needed.
- **A GitHub OIDC provider already exists** in the account (from RIZN), so `infra/bootstrap` uses
  `create_oidc_provider = false`.
- **The org uses the standard OIDC subject** (no custom template), so
  `repo:Celebration-Dev-Connect/<prefix>-*:*` works as written.
- **Blocker for budgets (FR-010)**: the account is a *linked* account in an AWS Organization, and
  AWS Budgets is refused until the **payer (management) account enables it**. See R12.

## R0b. Lessons from the first real deploy (2026-11-28, MVP)

- **GitHub's immutable OIDC subject**: new repos in this org sign in as
  `repo:Celebration-Dev-Connect@331682221/<repo>@<repo id>:…`, even though the org has no custom
  template. Both trust policies accept that form alongside the standard one, and `setup` looks up the
  org ID.
- **Express registers resources as the caller**: creating a service needs
  `ecs:RegisterTaskDefinition` (family `<cluster>-<service>`) plus `ecs:CreateService` /
  `UpdateService` on the team deploy role. The Express docs don't list these.
- **Express's default canary is slow for a hackathon**: a 5% canary with two 3-minute waits made a
  redeploy take ~10 min. Express refuses `ROLLING`, but canary with zero bake time is allowed and
  sticks across updates. Measured: first deploy ~4 min, redeploy ~4 min (242 s).
- **URLs are generated** (`xm-<id>…`), not derived from the service name, so the scoreboard URL is
  only known after it deploys.
- **Databases, verified live (Phase 5)**: `db-admin` creates, sizes, and resets team databases from
  inside the VPC. `check-isolation` confirmed each team's login gets `permission denied` on the other
  team's database (both directions). A guestbook entry survived a redeploy on both starters.
  Starters create their tables on startup, so **a reset must restart the app** (it answered 500
  until restarted). `db reset` now does this, and so must the scoreboard's Reset button.
- **Smoke test, first runs (2026-11-28)**: every functional step passed on both starters, twice:
  repo, database, init, first deploy (3.4–4.1 min), record saved, redeploy (4.0–4.8 min), same URL,
  record survived, isolation refused, every created resource tagged. Sequential took 38 min. In
  parallel the test path took ~10.3 min (under the 15-min target), and cleanup is now parallel
  too. Deleting test repos needs the `delete_repo` scope on the organizer's `gh` login.

## R1. Container runtime

- **Decision**: Amazon ECS **Express Mode** (`create-/update-/describe-/delete-express-gateway-service`),
  Fargate, `X86_64`, `cpu 256` / `memory 512`, `scalingTarget` min 1 / max 1, `healthCheckPath /`.
- **Rationale**: App Runner closed to new customers on 2026-04-30 and AWS points to Express Mode. One
  call turns an image into a service with an HTTPS URL. **Measured (2026-11-28):** the URL is
  generated, `https://xm-<32 hex>.ecs.<region>.on.aws/`, not derived from the service name, so it can't be
  predicted, but it stays the same across redeploys
  (returned in `service.activeConfigurations[].ingressPaths[].endpoint`). Updates create a new
  revision in place (rolling), so the name and URL stay stable. **Up to 25 Express services in one
  VPC share one ALB**, so ~7 apps (5 teams + scoreboard + smoke test) cost one ALB. Express defaults
  to 1 vCPU / 2 GB, so cpu and memory are always set explicitly to keep cost down.
- **Alternatives**: App Runner (closed to new customers). Lightsail container services (simple, but
  each needs a local Docker push and a separate per-service price; kept as fallback). Plain ECS +
  ALB via Terraform (more to build and own). Proxmox on-prem (rejected in event planning).
- **Risks to verify in the first smoke test**: ~~availability in `ca-central-1`~~ (confirmed, R0). Tasks in the default VPC's public subnets must get a public IP to pull from ECR, with no NAT
  gateway. Does `DeleteExpressGatewayService` leave behind the log group, metric alarm, or ACM
  certificate? Teardown sweeps by tag and name prefix anyway.

## R2. Taking an app offline (FR-008a/b)

- **Decision**: "Take offline" **swaps the image** to a tiny organizer-owned *paused* placeholder
  ("This app is paused by the hosts") and sets an SSM parameter `/launchpad/<prefix>/<team>/held =
  true`. The team's deploy workflow checks that flag first and refuses with a clear message. "Bring
  back" redeploys the last team image recorded in `/launchpad/<prefix>/<team>/last-image` and
  clears the flag.
- **Rationale**: The docs don't confirm that `minTaskCount: 0` is allowed. A placeholder is reliable,
  keeps the URL alive with a friendly message instead of a 503, and works through the same update
  call as deploys.
- **Alternatives**: Scale to zero (unconfirmed). Delete the service (loses the URL, slow to bring
  back).

## R3. Building images without Docker on laptops (FR-004)

- **Decision**: The **GitHub Actions runner** (`ubuntu-latest`) builds with `docker buildx` and
  pushes to ECR. Laptops never build images.
- **Rationale**: Runners include Docker, and builds are fast and free for org repos within normal
  minutes. No CodeBuild project is needed.
- **Alternatives**: AWS CodeBuild (another service and role to run). Local Docker (breaks the
  no-Docker promise).

## R4. AWS access from team repos (FR-003, no keys)

- **Decision**: **GitHub OIDC** to one IAM role `launchpad-<prefix>-team-deploy`, trusted only for
  `repo:Celebration-Dev-Connect/<prefix>-*` (StringLike on `sub`, using the org's OIDC subject prefix
  if it's customized, the same gotcha as RIZN). The permissions are scoped by name prefix: push to
  `<prefix>/*` ECR repos, create and update Express services named `<prefix>-*` with tag
  `app=<event-tag>`, `iam:PassRole` for only the two Launchpad task roles, read its own log groups,
  and read SSM `/launchpad/<prefix>/*`.
- **Rationale**: Same pattern as RIZN. No secrets anywhere, and teardown deletes the role.
- **Trade-off (accepted)**: One shared role means a determined team could change another team's
  service. That's acceptable for a 15-person friendly event, and the per-team alternative (a role
  per repo created on the day) adds moving parts.
- **Alternatives**: A role per team (more setup on the day). Access keys (rejected by the
  constitution).

## R5. Team databases (FR-013–016)

- **Decision**: One **RDS PostgreSQL 17 `db.t4g.micro`** in the default VPC, `publicly_accessible =
  false`, its security group allowing 5432 only from the Launchpad **apps security group** (passed to
  every Express service through `networkConfiguration.securityGroups`). Team databases and logins
  are created by a small **`db-admin` one-off ECS task** (same VPC) that runs `create <team>`,
  `reset <team>`, or `drop <team>`, and writes the team's connection string to **Secrets Manager**
  `launchpad/<prefix>/<team>/database-url`. Deploys inject it as `DATABASE_URL` through
  `primaryContainer.secrets[].valueFrom`.
- **Rationale**: The database isn't reachable from the internet (FR-008c), so provisioning has to
  run inside the VPC. A one-off task is the smallest thing that does that. The organizer command
  starts it with `aws ecs run-task`, and the scoreboard's "Reset database" button starts the same
  task, so the scoreboard only needs permission to run that one task definition.
- **Alternatives**: Lambda in the VPC (another runtime). A public RDS instance (rejected). A
  database server per team (cost).

## R6. Infrastructure as code

- **Decision**: **Terraform ≥ 1.10**, as in RIZN, in two stacks:
  - `infra/bootstrap`: S3 state bucket, GitHub OIDC provider (optional if one already exists), and
    the organizer role for this repo's workflows.
  - `infra/landing-zone`: apps security group, RDS, the
    `db-admin` task definition, IAM roles (team deploy, task execution, Express infrastructure,
    scoreboard), the paused placeholder image repo, budgets, cost tag activation, and org Actions
    variables (through the `gh` CLI in the setup command, not Terraform).
  - Resources created on the day (team ECR repos, Express services, secrets, log groups) are made by
    workflows and commands, tagged `app=<event-tag>`, and swept by teardown.
- **Rationale**: Chase already runs this pattern. State lives in S3, so the teardown button can run
  in GitHub Actions.
- **Alternatives**: CDK or CloudFormation (new tooling). ClickOps (not repeatable, so the smoke test
  can't stand up a fresh zone).

## R7. Organizer tooling (repo creation, invites, smoke test, teardown)

- **Decision**: One **Node 24 + TypeScript CLI `launchpad-admin`** (run with `tsx`, like RIZN's
  scripts) that shells out to `gh` and `aws` and calls the scoreboard's admin API. Commands:
  `setup`, `invite`, `create-repos`, `db`, `status`, `smoke-test`, `teardown`, `publish-template`.
  The **teardown button** is a `workflow_dispatch` workflow in this repo that runs `launchpad-admin
  teardown --confirm <word>` through the organizer role.
- **Rationale**: One language, matching the scoreboard stack. Chase's laptop already has `gh` and
  `aws` signed in. The CLI is testable with mocks.
- **Alternatives**: Bash scripts (hard to test, Windows-hostile). Terraform for repos (the GitHub
  provider adds another credential).

## R8. The team-facing `launchpad` command (FR-002a, FR-006, FR-008)

- **Decision**: A **POSIX `sh` script `./launchpad`** in the template, with subcommands `init`, `dev`,
  `test`, `deploy`, `status`, and `logs`. `deploy` runs `gh workflow run deploy.yml` then `gh run
  watch` and prints the URL from the run summary. `logs` points to the team's scoreboard page,
  where active DevConnect GitHub members can sign in and read logs. Windows users run it in **Git
  Bash**, which ships with Git for Windows.
- **Rationale**: Must work for Node teams, Python teams, and bring-your-own teams with nothing
  installed beyond git (and `gh` for command-line deploys). Every subcommand has a documented manual
  equivalent (the GitHub *Run workflow* button, etc.) for hand-coders (FR-011b).
- **Alternatives**: A Node CLI (Python teams may not have Node). A Makefile (not on Windows).

## R9. Local database with no install (FR-015a/b)

- **Decision**:
  - **Node starter**: Drizzle ORM with `drizzle-orm/node-postgres` when `DATABASE_URL` is set, else
    `drizzle-orm/pglite` with PGlite persisted to `./.data/pglite`. It's real Postgres in-process,
    with one schema and the same migrations.
  - **Python starter**: SQLAlchemy 2 with `psycopg` when `DATABASE_URL` is set, else SQLite at
    `./.data/app.db`. The starter's queries stay within the shared subset SQLAlchemy abstracts.
- **Rationale**: PGlite is JavaScript/WASM only. No mature in-process Postgres for Python turned up,
  and SQLite with SQLAlchemy is the standard no-install path. Both starters keep code unchanged
  between local and deployed.
- **Alternatives**: Docker Postgres (breaks no-Docker). Python driving PGlite through Node (needs
  Node).

## R10. Starter frameworks

- **Decision**:
  - **Node**: Node 24, TypeScript, Express 5 serving a server-rendered page + JSON API (no frontend
    build step), Drizzle, Vitest.
  - **Python**: Python 3.12, FastAPI + Jinja2 templates, SQLAlchemy 2, pytest.
  - Both: one "guestbook"-style demo (save and list records) that satisfies FR-015, a festive
    theme-pack hello page, one planted bug for "The Lost Sheep", and `/` returning 200 for the
    health check.
- **Rationale**: Small, popular, AI-agent-friendly, beginner-readable. Express matches RIZN.
- **Alternatives**: Next.js (build step, heavier image). Flask (FastAPI's typed routes help
  beginners and agents).

## R11. Agent instructions (FR-011a/b)

- **Decision**: **`AGENTS.md`** at the template root is the single source of instructions. `CLAUDE.md`
  contains only `@AGENTS.md` (Claude Code imports it), and `.github/copilot-instructions.md` contains
  only a pointer line. Codex and Copilot read `AGENTS.md` natively. The quickstart handout mirrors
  every step for humans.
- **Rationale**: Tool-neutral, one file to keep correct (constitution V).

## R12. Cost

- **Decision**: Budgets at **$25 / $50 / $100** monthly with email to the organizer. Cost allocation
  tag `app` activated.
- **Deferred (decided 2026-11-28)**: Chase owns the payer account too and will enable Budgets later. Until then budgets sit behind `enable_budgets = false`. Background: this account is a linked account, so budgets and cost allocation tags have
  to be enabled **from the payer account**. Preferred: whoever owns the payer account enables
  Budgets for linked accounts, or creates the three alerts there, filtered to this account and the
  event tag. Fallback if that can't happen before Dec 12: a CloudWatch alarm on
  `EstimatedCharges` (also needs billing alerts on at the payer), or at minimum a daily
  `launchpad-admin status` cost line read from Cost Explorer.
- **Estimate**: one shared ALB (~$0.55/day + low LCU), ~7 Fargate tasks at 0.25 vCPU / 0.5 GB (~$0.30
  per day each), RDS `db.t4g.micro` (~$0.40/day + 20 GB storage). That's about **$3–4/day** while
  live, under the spec's target. It's an estimate, so the budget alerts are the real control.
