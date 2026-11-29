---

description: "Task list for the AWS Launchpad"
---

# Tasks: AWS Launchpad: One-Day Container Deploy Kit

**Input**: Design documents from `specs/002-aws-launchpad/` ([plan](plan.md), [spec](spec.md),
[research](research.md), [data model](data-model.md), [contracts](contracts/),
[quickstart](quickstart.md))

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/

**Tests**: Included where the spec or constitution asks for them: the real-path smoke test (FR-017),
starter tests (the deploy runs them, FR-006a), and unit tests for organizer tooling (constitution
Development Workflow: "each commit leaves things working").

**Organization**: Tasks are grouped by user story so each story can be built and verified on its
own.

**Commits**: Per the constitution (v2.3.0), **commit after every task** with a Conventional Commit
that names the task id, e.g. `feat(launchpad): add deploy workflow build and push steps (T024)`.
Scopes: `infra`, `launchpad`, `admin`, `starter-node`, `starter-python`, `ci`, `docs`. Push after
each phase.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependency on unfinished tasks)
- **[Story]**: Which user story the task belongs to (US1, US1b, US2, US2b, US3, US4, US5, US6 from
  spec.md)

## Path Conventions

Paths follow [plan.md](plan.md) § Project Structure: `infra/`, `tools/launchpad-admin/`,
`launchpad/template/`, `.github/workflows/` at the repository root.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Repo scaffolding and tooling everything else builds on.

- [X] T001 Create the directory layout from plan.md: `infra/{bootstrap,landing-zone,db-admin,paused}/`, `tools/launchpad-admin/{src/commands,src/lib,tests}/`, `launchpad/template/{starters/node,starters/python,starters/byo,tests,.launchpad,.github/workflows}/`, each with a one-line `README.md` saying what lives there
- [X] T002 Create a root `package.json` with npm workspaces `tools/launchpad-admin` and `infra/db-admin`, `"engines": {"node": ">=24 <25"}`, and scripts `admin` (`tsx tools/launchpad-admin/src/index.ts`), `test`, `lint`, `typecheck`; add `tsconfig.base.json` (strict, ES2023, NodeNext)
- [X] T003 [P] Add ESLint + Prettier config at the root (`eslint.config.mjs`, `.prettierrc`), matching `../rizn-fear-factor` conventions
- [X] T004 [P] Add `.github/workflows/ci.yml` running on pull requests and pushes to `main`: `npm ci`, `npm run lint`, `npm run typecheck`, `npm test`, `terraform fmt -check -recursive infra`, and `shellcheck launchpad/template/launchpad`
- [X] T005 [P] Add `tools/launchpad-admin/event.json` with `{"prefix":"xmas26","eventTag":{"key":"app","value":"devconnect-hackathon-2026"},"region":"ca-central-1","org":"Celebration-Dev-Connect","scoreboardUrl":""}` and add `SCOREBOARD_PASSCODE`, `*.tfvars`, `.terraform/` to `.gitignore` if missing

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: AWS bootstrap, the landing-zone core, and the organizer CLI skeleton. Every story needs these.

**⚠️ CRITICAL**: No user story work can begin until this phase is complete.

- [X] T006 Write `infra/bootstrap/main.tf` + `variables.tf` + `outputs.tf` (adapted from `../rizn-fear-factor/infra/bootstrap`): S3 state bucket (versioned, private), GitHub OIDC provider guarded by `var.create_oidc_provider` (**set `false`: account `534590243086` already has one**, see research R0), provider `default_tags` = the event tag, and output `state_bucket`, `oidc_provider_arn`
- [X] T007 Add the `organizer` IAM role to `infra/bootstrap/main.tf`, trusted only by `repo:Celebration-Dev-Connect/celebration-hackathon:environment:production` (support `var.github_sub_prefix` for a custom org OIDC subject), with permissions limited to resources carrying the event tag plus read/write on the state bucket (contracts/aws-iam.md row `organizer`)
- [X] T008 Write `infra/landing-zone/{main,variables,outputs}.tf` with the S3 backend, `var.prefix`, `var.event_tag`, `var.region`, the default VPC and its subnets as data sources, `default_tags` = event tag, and outputs `subnets`, `apps_sg_id`
- [X] T009 Add the apps security group `launchpad-<prefix>-apps` to `infra/landing-zone/network.tf` (egress all; no ingress except what Express Mode's shared ALB needs)
- [X] T010 Add IAM roles to `infra/landing-zone/iam.tf`: `launchpad-<prefix>-task-execution` for team apps (`AmazonECSTaskExecutionRolePolicy` + `secretsmanager:GetSecretValue` on `launchpad/<prefix>/*/database-url` **only**, with an explicit deny on `launchpad/<prefix>/scoreboard/*`), `launchpad-<prefix>-scoreboard-execution` (`GetSecretValue` on `launchpad/<prefix>/scoreboard/*` only; not passable by `team-deploy`), and `launchpad-<prefix>-express-infrastructure` (`AmazonECSInfrastructureRoleforExpressGatewayServices`), exactly per contracts/aws-iam.md
- [X] T011 Add the `launchpad-<prefix>-team-deploy` OIDC role to `infra/landing-zone/iam.tf`, trusted for `sub` StringLike `repo:Celebration-Dev-Connect/<prefix>-*:*` and `aud` `sts.amazonaws.com`, with exactly the scoped permissions in contracts/aws-iam.md row `team-deploy` (no secret-value reads, no deletes, no IAM changes, **no `ecs:RunTask`**, `<prefix>-scoreboard` explicitly denied, `iam:PassRole` only for team `task-execution` and `express-infrastructure`)
- [X] T012 Add SSM parameter `/launchpad/<prefix>/closed` = `false` and the budgets to `infra/landing-zone/cost.tf`: monthly budget with email alerts at **$25, $50, and $100** to `var.organizer_email`, plus cost allocation tag activation for the event tag key (FR-010). **Budgets are deferred:** Chase owns the payer account and will enable Budgets there later. Until then, build the SSM parameter now and put the budget resources behind `var.enable_budgets` (default `false`) so `setup` works without them (research R0/R12)
- [X] T013 Implement shared CLI libraries in `tools/launchpad-admin/src/lib/`: `naming.ts` (slug rule `^[a-z0-9]([a-z0-9-]{0,38}[a-z0-9])?$`, repo `<prefix>-<slug>`, service `<prefix>-<slug>`, db `<prefix>_<slug_with_underscores>`, paths `launchpad/<prefix>/<slug>/database-url`, `/launchpad/<prefix>/<slug>/held`, `/launchpad/<prefix>/<slug>/last-image`; `test-*` slugs reserved), `output.ts` (`✓ / – / ✗` lines, non-zero exit if any ✗), `exec.ts` (typed wrappers for `gh` and `aws` calls), `event.ts` (load and validate `event.json`)
- [X] T014 [P] Unit-test `naming.ts` in `tools/launchpad-admin/tests/naming.test.ts`: valid/invalid slugs, reserved `test-*`, derived names, and that `APP_DATABASE_URL` / `APP_PORT` are rejected by the `APP_*` rule `^APP_[A-Z0-9_]{1,60}$`
- [X] T015 Implement `tools/launchpad-admin/src/index.ts` (command router with help text listing every command from contracts/admin-cli.md) and `src/lib/scoreboard.ts` (client for `GET /people`, `PATCH /people/:id/github-status`, `GET /teams`, `PATCH /teams/:id/launchpad` with the `X-Host-Passcode` header from `SCOREBOARD_PASSCODE`, per contracts/scoreboard-integration.md §1)
- [X] T016 [P] Add a fake scoreboard for tests in `tools/launchpad-admin/tests/fakes/scoreboard.ts` (in-memory server implementing the §1 endpoints, rejecting a wrong passcode with 401)
- [X] T017 Implement the `setup` command in `tools/launchpad-admin/src/commands/setup.ts`: run `terraform init/apply` for `infra/landing-zone`, read its outputs, set org Actions **variables** (`LAUNCHPAD_PREFIX`, `LAUNCHPAD_REGION`, `LAUNCHPAD_ROLE_ARN`, `LAUNCHPAD_EVENT_TAG`, `LAUNCHPAD_EXECUTION_ROLE_ARN`, `LAUNCHPAD_INFRA_ROLE_ARN`, `LAUNCHPAD_APPS_SG`, `LAUNCHPAD_SUBNETS`) via `gh variable set --org`; warn if the org uses a custom OIDC subject; safe to re-run (FR-009)

**Checkpoint**: `npm run admin -- setup` works twice with no changes the second time (quickstart Scenario 1, minus the database).

---

## Phase 3: User Story 1: Beginner team gets a live URL (Priority: P1) 🎯 MVP

**Goal**: A team repo created from the template deploys with *Run workflow* (or `./launchpad deploy`) and shows an HTTPS URL + QR code, with no AWS keys anywhere.

**Independent Test**: `npm run admin -- create-repos --team demo-mvp` (manual test teams use `demo-*`; `test-*` is reserved for the smoke test, whose cleanup deletes it), push a change, run **Deploy**, open the URL on a phone (spec US1 scenarios 1–3).

- [X] T018 [P] [US1] Create the minimal Node starter in `launchpad/template/starters/node/`: Express 5 + TypeScript app serving a festive hello page at `/` (wording from a `theme.ts` file, not hard-coded) on `process.env.PORT ?? 8080`, `package.json` scripts `dev`/`start`/`test`, and a multi-stage `Dockerfile` (Node 24 slim, non-root, `EXPOSE 8080`)
- [X] T019 [P] [US1] Add `launchpad/template/starters/node/tests/app.test.ts` (Vitest + supertest): `/` returns 200 and contains the hello text
- [X] T020 [US1] Write the `launchpad` script skeleton in `launchpad/template/launchpad` (POSIX `sh`, `set -eu`): subcommand router, `✗ … → …` error helper, `gh` presence check with the exact message from contracts/team-cli.md, and reading `.launchpad/manifest.json` without `jq` (portable `sed`)
- [X] T021 [US1] Implement `./launchpad deploy [--no-wait]` and `./launchpad status` in `launchpad/template/launchpad` per contracts/team-cli.md: warn on unpushed changes, `gh workflow run deploy.yml --ref main`, `gh run watch`, print the URL from the run output; `status` shows the last 3 runs and whether the URL responds
- [X] T022 [US1] Create `launchpad/template/.github/workflows/deploy.yml` with **only** `workflow_dispatch` (no `push` trigger, FR-006), `permissions: id-token: write, contents: read`, concurrency group `deploy-${{ github.repository }}` with `cancel-in-progress: false`, an OIDC login step using `vars.LAUNCHPAD_ROLE_ARN`, and a first step deriving `TEAM` = repository name minus `<prefix>-` (from the manifest), validated against the slug rule `^[a-z0-9]([a-z0-9-]{0,38}[a-z0-9])?$`
- [X] T023 [US1] Add steps 1–3 to `deploy.yml` (contracts/deploy-workflow.md): stop with the exact "Launchpad is closed" message if SSM `/launchpad/<prefix>/closed` is `true` or role assumption fails; stop if required files are missing ("Deploy setup files were removed or changed: restore them from the template."); stop if `/launchpad/<prefix>/<team>/held` is `true` ("Your app is held offline by the hosts. Talk to Chase or Caleb.")
- [X] T024 [US1] Add steps 5–6 to `deploy.yml`: `docker buildx build` from the root `Dockerfile` (linux/amd64), create ECR repo `<prefix>/<team>` with the event tag if missing, push tag = full git SHA
- [X] T025 [US1] Add step 8 to `deploy.yml`: create or update Express service `<prefix>-<team>` with cpu `256`, memory `512`, scalingTarget min 1 / max 1, healthCheckPath `/`, env `PORT=8080`, log group `/launchpad/<prefix>/<team>` (create with 7-day retention if missing), `networkConfiguration` = `vars.LAUNCHPAD_SUBNETS` + `vars.LAUNCHPAD_APPS_SG`, the event tag; wait up to 10 minutes for healthy; write SSM `last-image`
- [X] T026 [US1] Add step 9 to `deploy.yml`: write the URL (from `ingressPaths[].endpoint`) as a link, a `qrencode -t UTF8` QR code, the commit, and the logs link to `$GITHUB_STEP_SUMMARY`; set job output `url`; on an unhealthy deploy print "Your app didn't start: is it listening on $PORT?" plus the last 40 log lines (FR-008c)
- [X] T027 [US1] Implement `invite` in `tools/launchpad-admin/src/commands/invite.ts`: read scoreboard people; for each person with a username not in the org, `gh api` org invite; write `githubStatus` (`invited` / `in-org` / `not-found`) back; re-runnable (FR-012c)
- [X] T028 [US1] Implement `publish-template` in `tools/launchpad-admin/src/commands/publish-template.ts`: copy `launchpad/template/` to a temp dir, **stamp `prefix` and `scoreboardUrl` from `event.json` into `.launchpad/manifest.json`**, exclude `docs/hosts/`, push to `Celebration-Dev-Connect/launchpad-template` (create if missing, mark `is_template: true`), commit message `chore: publish template <git sha>`
- [X] T029 [US1] Implement `create-repos [--team <slug>]` in `tools/launchpad-admin/src/commands/create-repos.ts`: read scoreboard teams; `gh repo create <org>/<prefix>-<slug> --template <org>/launchpad-template --private=false`; grant each member with a GitHub username `push`; skip members without GitHub with the note "no GitHub username: pair with a teammate or add one later"; write `repoUrl` back; safe to re-run (FR-012, 012a, 012d)
- [X] T030 [P] [US1] Unit-test `invite` and `create-repos` in `tools/launchpad-admin/tests/repos.test.ts` against the fake scoreboard and a mocked `gh`: re-runs make no duplicates, members without GitHub are skipped with the note, unknown usernames become `not-found`

**Checkpoint**: MVP. A test team deploys the Node hello app by button and by `./launchpad deploy`, with no keys (SC-003). Commit, push.

---

## Phase 4: User Story 1b: Team sets up its repo in one step (Priority: P1)

**Goal**: `./launchpad init` (or an agent) picks Node, Python, or bring-your-own and tidies the repo.

**Independent Test**: In three fresh copies, run `init node`, `init python`, `init byo`; deploy each (spec US1b scenarios 1–4).

- [X] T031 [P] [US1b] Create the Python starter in `launchpad/template/starters/python/`: FastAPI + Jinja2 hello page at `/` (wording from `theme.py`), `uvicorn` on `$PORT` (default 8080), `requirements.txt`, `Dockerfile` (python:3.12-slim, non-root, `EXPOSE 8080`), `tests/test_app.py` (pytest: `/` returns 200)
- [X] T032 [P] [US1b] Create the bring-your-own starter in `launchpad/template/starters/byo/`: a heavily commented sample `Dockerfile` explaining the `$PORT` contract and "one container per team", a `test.sh` stub that prints "no tests defined" and exits 0
- [X] T033 [US1b] Implement `./launchpad init [node|python|byo]` in `launchpad/template/launchpad`: interactive prompt if no argument; move the chosen starter's files to the repo root; delete `starters/`; update `.launchpad/manifest.json`, keeping the stamped `prefix` and `scoreboardUrl` and adding `starter`, `testCommand`, `"templateVersion": "1"` (`testCommand`: `npm test`, `pytest`, or `.launchpad/test.sh`); `git commit -m "chore: set up <starter> starter"`; refuse a second run with "This repo is already set up with the <starter> starter. → Nothing to do." (FR-002a)
- [X] T034 [US1b] Add `deploy.yml` step 4: run `manifest.testCommand` (set up Node 24 or Python 3.12 by starter) and stop with "Tests failed, so nothing was deployed." on failure (FR-006a)
- [X] T035 [P] [US1b] Test the script in `launchpad/template/tests/launchpad.test.ts` (Vitest running the script inside temp git repos): `init` for each starter produces the right files and commit, a second `init` changes nothing, an unknown starter fails with the `✗ … → …` format

**Checkpoint**: All three starters deploy, and tests gate deploys.

---

## Phase 5: User Story 6: Saved data survives redeploys (Priority: P1)

**Goal**: Each team app gets its own private database as `DATABASE_URL`, and local dev needs no database install.

**Independent Test**: Save a record via the starter's form, redeploy, record still there; Team A's login can't read Team B's database (spec US6 scenarios 1–3).

- [ ] T036 [US6] Add RDS to `infra/landing-zone/database.tf`: Postgres 17, `db.t4g.micro`, 20 GB gp3, `publicly_accessible = false`, security group allowing 5432 **only** from `launchpad-<prefix>-apps`, master password managed in Secrets Manager, deletion protection off and skip final snapshot (disposable), event tag
- [ ] T037 [US6] Build `infra/db-admin/` (Node 24 + TS + `pg`): `src/index.ts` with commands `create <slug>` (database `<prefix>_<slug_with_underscores>`, login of the same name with a random 32-char password, `REVOKE CONNECT ON DATABASE … FROM PUBLIC`, grant `CONNECT` to its own login only, write `postgres://…?sslmode=require` to Secrets Manager `launchpad/<prefix>/<slug>/database-url` with the event tag), `reset <slug>` (drop and recreate, keeping the same secret), `drop <slug>`, `size <slug>`, `check-isolation <a> <b>` (read team A's connection string, connect **as team A's login**, attempt to connect to team B's database, exit 0 only if refused); plus a `Dockerfile`
- [ ] T038 [P] [US6] Unit-test db-admin SQL generation in `infra/db-admin/tests/sql.test.ts`: identifiers are quoted, slugs that fail the slug rule are rejected, `reset` never touches another team's database
- [ ] T039 [US6] Add the `db-admin` ECS task definition and its `launchpad-<prefix>-db-admin-task` role (read the master secret; manage only `launchpad/<prefix>/*/database-url`) to `infra/landing-zone/db-admin.tf`, and its ECR repo; have `setup` (T017) build and push the db-admin image
- [ ] T040 [US6] Implement `db create|reset|drop|size <slug>` in `tools/launchpad-admin/src/commands/db.ts`: `aws ecs run-task` (Fargate, apps subnets and SG) and wait for exit 0; `reset` asks for the slug again to confirm (FR-016); call `db create` from `create-repos` (T029)
- [ ] T041 [US6] Add `deploy.yml` step 7: `DescribeSecret` on `launchpad/<prefix>/<team>/database-url`; if it doesn't exist, stop with "Your team's database isn't set up yet. Ask a host to run create-repos for your team." (the workflow must **never** call `ecs:RunTask`, see contracts/aws-iam.md); otherwise pass it to the Express service as `secrets: [{name: DATABASE_URL, valueFrom: <secret ARN>}]`
- [ ] T042 [P] [US6] Add the data layer to the Node starter in `launchpad/template/starters/node/src/db.ts`: Drizzle with `drizzle-orm/node-postgres` when `DATABASE_URL` is set, else `drizzle-orm/pglite` persisted at `./.data/pglite` (git-ignored); one `entries` table and migrations run on startup; a guestbook-style form + list on `/` (FR-015, FR-015a/b)
- [ ] T043 [P] [US6] Add the data layer to the Python starter in `launchpad/template/starters/python/app/db.py`: SQLAlchemy 2 with `psycopg` when `DATABASE_URL` is set (normalize `postgres://` to `postgresql+psycopg://`), else SQLite at `./.data/app.db` (git-ignored); same `entries` table and guestbook form (FR-015, FR-015a/b)
- [ ] T044 [P] [US6] Add persistence tests: `starters/node/tests/entries.test.ts` (save → restart the PGlite instance → still there) and `starters/python/tests/test_entries.py` (save → new engine on the same SQLite file → still there)
- [ ] T045 [US6] Implement `./launchpad dev` in `launchpad/template/launchpad`: run the starter locally on `http://localhost:8080`, mentioning "using the built-in local database" unless `DATABASE_URL` is set; for `byo`, print how to run their own app

**Checkpoint**: Saved data survives redeploys, and local dev works offline with nothing installed but Node or Python.

---

## Phase 6: User Story 2: Organizer sets up and tears down (Priority: P1)

**Goal**: Setup is re-runnable; teardown is on demand only (button or command), lists everything first, never touches GitHub, and leaves zero tagged resources. Hosts can see and manage apps.

**Independent Test**: Set up, deploy two test repos, tear down, confirm nothing tagged remains and the repos' deploys say "Launchpad is closed" (spec US2 scenarios 1–4, quickstart Scenario 8).

- [ ] T046 [US2] Implement `teardown --confirm <word>` in `tools/launchpad-admin/src/commands/teardown.ts`: refuse unless `<word>` equals the prefix; set SSM `closed=true`; list every resource with the event tag (Resource Groups Tagging API) and offer a scoreboard export (`GET /api/admin/export` if available); then delete Express services `<prefix>-*`, ECR repos `<prefix>/*`, secrets `launchpad/<prefix>/*`, log groups `/launchpad/<prefix>/*` and any left by Express, SSM `/launchpad/<prefix>/*` except `closed`; run `terraform destroy` on `infra/landing-zone`; re-list and fail if anything tagged remains; **never call GitHub** (FR-009a/b/c)
- [ ] T047 [P] [US2] Unit-test teardown ordering and safety in `tools/launchpad-admin/tests/teardown.test.ts`: wrong confirm word does nothing, no `gh` calls are ever made, a leftover tagged resource makes it fail
- [ ] T048 [US2] Add the teardown button `.github/workflows/teardown.yml`: `workflow_dispatch` with a required `confirm` input that must equal `vars.LAUNCHPAD_PREFIX`, runs only on `main` in the `production` environment, assumes the `organizer` role via OIDC, and runs `npm run admin -- teardown --confirm "${{ inputs.confirm }}"`. No `schedule` or other trigger, ever (FR-009a)
- [ ] T049 [US2] Build the paused placeholder in `infra/paused/` (static nginx-unprivileged on 8080 serving "This app is paused by the hosts") and its ECR repo `launchpad/<prefix>/paused` in `infra/landing-zone/paused.tf`; have `setup` build and push it
- [ ] T050 [US2] Implement `status [--sync-urls]` in `tools/launchpad-admin/src/commands/status.ts`: table of every team with repo, last deploy (from `gh run list`), URL, HTTP health, `held`, and database size (`db size`) (FR-008); `--sync-urls` writes each live team's URL to the scoreboard with `PATCH /teams/:id/launchpad {appUrl}` (FR-005a)
- [ ] T051 [US2] Add the `launchpad-<prefix>-scoreboard-task` role to `infra/landing-zone/scoreboard-role.tf` with exactly the permissions in contracts/scoreboard-integration.md §3 (list/describe apps, `ecs:UpdateService` force deploy on team services, `ecs:UpdateExpressGatewayService` on team services + PassRole for task-execution only, SSM `held`/`last-image`, `ecs:RunTask` on db-admin only, `logs:FilterLogEvents` on `/launchpad/<prefix>/*`); explicitly deny anything on `<prefix>-scoreboard`; export its ARN for spec 001
- [ ] T052 [US2] Extend `tools/launchpad-admin/src/commands/setup.ts` so it runs `db create scoreboard` and creates Secrets Manager `launchpad/<prefix>/scoreboard/passcode` (value prompted, never logged) for spec 001; both scoreboard secrets are readable only through `scoreboard-execution` (T010)

**Checkpoint**: The full lifecycle (setup → deploy → status → teardown) works, and teardown is verified empty.

---

## Phase 7: User Story 2b: Organizer tests the landing zone before event day (Priority: P1)

**Goal**: A one-command, real-path smoke test that cleans up after itself.

**Independent Test**: Run `smoke-test` twice in a row on a fresh landing zone; both pass; no `test-*` resources remain (spec US2b, SC-007).

- [ ] T053 [US2b] Implement `smoke-test [--keep]` in `tools/launchpad-admin/src/commands/smoke-test.ts`: for `node` then `python`, create repo `<prefix>-test-<6 random chars>` from the template → **`db create test-<6 random chars>`** (deploys stop without a database, see contracts/deploy-workflow.md step 7) → clone to a temp dir → `./launchpad init <starter>` → push → `./launchpad deploy` → GET URL = 200 → POST a record → redeploy → **URL unchanged** and record still listed (FR-005) → run `db check-isolation <node-test> <python-test>` and expect a pass (US6 scenario 3) → pass/fail per step with timing; total target < 15 min
- [ ] T054 [US2b] Add smoke-test cleanup in the same file (runs on pass **or** fail, unless `--keep`): delete the test Express services, ECR repos, secrets, log groups, SSM params, databases (`db drop`), and the `<prefix>-test-*` GitHub repos; then assert nothing named `<prefix>-test-*` remains
- [ ] T055 [US2b] Add an event-tag audit to the smoke test: list every resource the run created and fail if any lacks the event tag (data-model.md validation rule)

**Checkpoint**: `npm run admin -- smoke-test` passes. That's the acceptance gate for every later change.

---

## Phase 8: User Story 3: App secrets without copying keys around (Priority: P2)

**Goal**: Repo secrets named `APP_*` reach the app as environment variables, masked in logs.

**Independent Test**: Add `APP_GREETING=hi`, deploy, the app sees `GREETING=hi`, and the value never appears in run logs (spec US3, quickstart Scenario 6).

- [ ] T056 [US3] Add `APP_*` pass-through to `deploy.yml`: expose `${{ toJSON(secrets) }}` to a step that keeps only names matching `^APP_[A-Z0-9_]{1,60}$`, rejects `APP_DATABASE_URL`/`APP_PORT` with a clear message, masks every value with `::add-mask::`, and passes them as `environment` entries named without the `APP_` prefix (FR-007)
- [ ] T057 [P] [US3] Show secret usage in both starters' READMEs (`launchpad/template/starters/{node,python}/README.md`): "Add a repo secret named `APP_OPENAI_API_KEY`; your app reads `OPENAI_API_KEY`", with the reminder that logs are public, so never print it

**Checkpoint**: Secrets flow from GitHub to the app with nothing in code or logs.

---

## Phase 9: User Story 4: Any coding agent can drive the kit, and so can a human (Priority: P2)

**Goal**: One tool-neutral `AGENTS.md`, pointer-only tool files, and a handout that covers every step by hand.

**Independent Test**: Claude Code, GitHub Copilot, and Codex each set up and deploy a test repo from `AGENTS.md`; a no-AI person does the same from `QUICKSTART.md` (spec US4 scenarios 1–3, quickstart Scenarios 4–5).

- [ ] T058 [US4] Write `launchpad/template/AGENTS.md`: the `$PORT` contract, one container, `./launchpad init|dev|test|deploy|status|logs` with when to use each, how to read the deploy summary and common errors, `APP_*` secrets, "**logs are public: never print secrets or personal data**", "use made-up data", "never add a `push` trigger to deploy.yml", and "don't remove Launchpad files" (FR-011, FR-008c)
- [ ] T059 [P] [US4] Add pointer-only files: `launchpad/template/CLAUDE.md` containing only `@AGENTS.md`, and `launchpad/template/.github/copilot-instructions.md` containing only "Follow the instructions in AGENTS.md at the repository root." (FR-011a)
- [ ] T060 [US4] Write `launchpad/template/QUICKSTART.md`, the one-page participant handout with a manual path for every `AGENTS.md` step (GitHub *Run workflow* button, local commands, where the URL/QR and logs are, Windows = Git Bash), plus the pre-event checklist: GitHub account and send us your username, git installed, and "AI is bring-your-own and optional" (FR-011b, FR-019)
- [ ] T061 [US4] Implement `./launchpad logs [--lines N]` in `launchpad/template/launchpad`: `curl` `<manifest.scoreboardUrl>/api/teams/<slug>/logs?lines=N` (default 200; slug = repo name minus `<prefix>-`, from `git remote get-url origin`) and print it; a 404 explains "no deploys yet"
- [ ] T062 [US4] Run quickstart Scenario 5 with Claude Code, GitHub Copilot, and Codex and record results in `specs/002-aws-launchpad/checklists/agent-verification.md`; fix `AGENTS.md` wording for any agent that strays (FR-011a "verified with all three")

**Checkpoint**: Any agent, or no agent, can get from repo to live URL.

---

## Phase 10: User Story 5: Bring any stack (Priority: P2)

**Goal**: Any repo with a valid root `Dockerfile` on `$PORT` deploys the same way; extras are ignored with a clear note.

**Independent Test**: Deploy a Go or .NET hello world with `init byo` and its own `Dockerfile` (spec US5).

- [ ] T063 [US5] In `deploy.yml` step 5, print a notice "Only the root Dockerfile is deployed (one container per team); the database is provided as DATABASE_URL" when `docker-compose.yml`, `compose.yaml`, or extra `Dockerfile`s exist (FR-001 edge case)
- [ ] T064 [P] [US5] Add a non-JS/Python fixture app (e.g. Go `net/http` on `$PORT`) in `launchpad/template/tests/fixtures/byo-go/` and a smoke-test option `smoke-test --byo` that deploys it through the `byo` starter

**Checkpoint**: Bring-your-own stacks are on the paved road too.

---

## Phase 11: Polish & Cross-Cutting Concerns

- [ ] T065 [P] Add the "Lost Sheep" planted bug to each starter (e.g. an off-by-one in the guestbook list in `starters/node/src/entries.ts` and `starters/python/app/entries.py`) with a failing-only-when-noticed behavior, and document the fix privately in `docs/hosts/lost-sheep-answers.md` (excluded from the published template)
- [ ] T066 [P] Write `infra/README.md` (bootstrap → setup → smoke test → teardown, OIDC subject-prefix gotcha, region fallback, cost estimate) following `../rizn-fear-factor/infra/README.md` style
- [ ] T067 [P] Update the root `README.md` "What's here" table with `infra/`, `tools/launchpad-admin/`, and `launchpad/template/`
- [ ] T068 Run the full `quickstart.md` (Scenarios 1–8) against real AWS and record pass/fail and timings in `specs/002-aws-launchpad/checklists/quickstart-run-1.md`, including the time from `./launchpad init` to a saved record that survives a restart locally (SC-006a, target < 5 min); fix any failures as separate commits
- [ ] T069 Run the smoke test on two more separate days before Dec 12 (one being the Dec 10 rehearsal) and log the results in the same checklist file (SC-007)
- [ ] T070 Verify cost after one day live in AWS Billing (by event tag) and update the cost estimate in `infra/README.md` and the event plan if it differs from ~$3–4/day (SC-005)

---

## Dependencies & Execution Order

### Phase dependencies

- **Setup (1)** → **Foundational (2)** → user stories.
- **US1 (3)** is the MVP and blocks US1b, US6, US2b, US3, US5, because they all extend `deploy.yml`
  and the template.
- **US1b (4)** and **US6 (5)** can run in parallel after US1 (different files, except `deploy.yml`
  steps 4 and 7: do them in order T034 → T041).
- **US2 (6)** can start after Foundational for teardown/status, but its independent test needs US1.
- **US2b (7)** needs US1, US1b, and US6 (it exercises init, both starters, and databases).
- **US3 (8)**, **US4 (9)**, **US5 (10)** need US1 + US1b. US4's T061 needs spec 001's logs
  endpoint (use the fake scoreboard until then).
- **Polish (11)** last. T068/T069 need everything.

### Cross-feature dependency (spec 001)

T015/T016, T027, T029, T046, T051/T052, and T061 depend on the scoreboard API in
contracts/scoreboard-integration.md. Build against the fake scoreboard (T016) and switch to the real
one when spec 001 ships.

### Within each story

Template files → workflow steps → organizer commands → tests → checkpoint. One commit per task.

## Parallel Opportunities

- **Phase 1**: T003, T004, T005 together.
- **Phase 2**: T014 and T016 alongside the Terraform tasks (T006–T012 touch different files after T008).
- **US1**: T018 + T019 (starter) in parallel with T020–T026 (script and workflow), then T027–T029
  (CLI) with T030.
- **US1b + US6**: T031, T032, T042, T043, T044 are all separate starter files.
- **US4**: T059 in parallel with T058/T060.

```text
# Example: kick off US6 starter work together
T042 Node data layer      (launchpad/template/starters/node/src/db.ts)
T043 Python data layer    (launchpad/template/starters/python/app/db.py)
T044 Persistence tests    (both starters' tests/)
```

## Implementation Strategy

### MVP first (by ~Dec 4)

1. Phases 1–2 (setup, bootstrap, landing-zone core, CLI skeleton).
2. Phase 3 (US1): one Node hello app deployed by button with no keys. **Stop and validate.**

### Incremental delivery (by Dec 6, the plan's Launchpad milestone)

3. US1b + US6 (starters, init, databases) → US2 (teardown, status, scoreboard role) → US2b (smoke
   test passing).
4. US3, US4, US5 → Polish. Smoke test on three separate days, including the Dec 10 rehearsal.

### Two people

- **Chase**: Phase 2 Terraform, `deploy.yml` (T022–T026, T034, T041, T056), US2, US2b.
- **Caleb**: starters (T018/T019, T031/T032, T042–T044), `AGENTS.md` + handout (T058–T060), the
  Lost Sheep bug (T065). This matches the event plan's split.
