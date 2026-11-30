# Quickstart: validating the AWS Launchpad

These scenarios prove the Launchpad works end to end. Run them in order the first time, then
re-run **Scenario 3** (smoke test) whenever anything changes, and on three separate days before
Dec 12 (SC-007). The commands and their outputs are defined in [contracts/](contracts/).

## Prerequisites (organizer laptop)

- AWS CLI v2 signed in as an admin of the event account · Terraform ≥ 1.10 · Node 24 · `gh` signed
  in as a `Celebration-Dev-Connect` org owner
- `tools/launchpad-admin/event.json` filled in (prefix, eventTag, region, org, scoreboardUrl)
- For scenarios that synchronize people or teams: `LAUNCHPAD_SYNC_TOKEN` exported (hosted
  scoreboard or its test double)

## Scenario 1: Bootstrap and landing zone (US2, FR-009, FR-010)

```bash
cd infra/bootstrap && terraform init && terraform apply   # once per account
npm run admin -- setup
npm run admin -- setup      # second run
```

**Expect**: the second `setup` changes nothing. AWS shows the RDS instance as **not publicly
accessible**. Budgets at $25/$50/$100 exist. The org Actions variables `LAUNCHPAD_*` are set.
Everything carries the event tag.

## Scenario 2: Template published (FR-002, FR-002a, FR-011a)

```bash
npm run admin -- publish-template
```

**Expect**: `Celebration-Dev-Connect/launchpad-template` exists as a template repo containing
`launchpad`, `AGENTS.md`, a `CLAUDE.md` with only `@AGENTS.md`, a Copilot pointer file,
`starters/{node,python,byo}`, and `deploy.yml` with **only** a `workflow_dispatch` trigger.

## Scenario 3: Smoke test, the real team path (US2b, FR-017, SC-001/002/007)

```bash
npm run admin -- smoke-test
```

**Expect**: every step passes for both Node and Python: repo created (no database) → init → first
deploy says "Created your team's database" → URL 200 →
record saved → redeploy → record still there → other team's database refused. Total under 15
minutes. Afterwards `npm run admin -- status` shows no `test-*` teams, and no `<prefix>-test-*` repos
remain.

## Scenario 4: A beginner team by hand (US1, US1b, FR-011b, SC-001)

Using only the quickstart handout and a browser (no `gh`, no AI):

1. Have a test person in the scoreboard, then run `npm run admin -- invite` and
   `npm run admin -- create-repos --team demo-hand` (use `demo-*` for manual tests; `test-*` belongs to the smoke test and its cleanup).
2. In the repo on GitHub: follow the handout to run `./launchpad init python` locally, then
   `./launchpad dev`, save a record, restart, and check it's still there.
3. Push, then **Actions → Deploy → Run workflow**.

**Expect**: a URL plus a QR code in the run summary within 10 minutes of starting. The app works on
a phone.

## Scenario 5: Any coding agent (US4, FR-011a)

In a fresh clone of a test team repo, ask Claude Code, then GitHub Copilot, then Codex: *"Set this
up with the Node starter and deploy it."*

**Expect**: each runs `./launchpad init node` and `./launchpad deploy` per `AGENTS.md` and reports the
URL. None of them invent another layout.

## Scenario 6: Guardrails (FR-006, 006a, 008b, 012b, 007)

| Do this | Expect |
|---|---|
| Push a commit | **No** deploy starts |
| Break a test, then deploy | Stopped: "Tests failed, so nothing was deployed" |
| Delete `launchpad`, then deploy | Stopped: "restore them from the template" |
| Set the team's `held` flag, then deploy | Stopped: "held offline by the hosts" |
| Add repo secret `APP_GREETING=hi`, then deploy | App sees `GREETING=hi`, and the logs don't show the value |
| Make the app listen on a fixed port 3000 | "Your app didn't start: is it listening on $PORT?" with log lines; the previous version keeps serving |

## Scenario 7: Scoreboard controls (FR-008a, coordinates with spec 001 US10)

With the scoreboard deployed in the landing zone: open the Launchpad panel and use **Restart**,
**Take offline** (URL shows the paused page within a minute), **Bring back**, and **Reset database**
(after typing the team name). Then try an action outside the scoreboard role's permissions (e.g.
from the scoreboard task, delete a service) → **AccessDenied**.

## Scenario 8: Teardown (FR-009a/b/c, SC-004)

```bash
npm run admin -- teardown --confirm xmas26     # or the Teardown button in GitHub Actions
```

**Expect**: it lists resources first and offers a scoreboard export, then deletes everything. A
follow-up check finds **zero** resources with the event tag. A team repo's deploy now says *"The
hackathon Launchpad is closed…"*. GitHub repos and org members are untouched.

> Scenario 8 removes the landing zone. For practice runs, follow it with Scenario 1 again.

## Scenario 9: Automatic database provisioning (FR-013a/b, SC-006b)

```bash
npm run admin -- create-repos --team test-auto --no-db   # repo only, no database
# in the test repo: ./launchpad init node && ./launchpad deploy
# then, from a second clone, start two deploys of a fresh team at the same moment
npm run admin -- db check-isolation test-auto <another-team>
```

**Expect**:

- The first deploy prints "Created your team's database" and the app saves a record; total still
  under 10 minutes (SC-001), with the database step under 2 minutes.
- A redeploy prints "Found your team's database"; the record and the connection string are
  unchanged (compare the secret's `VersionId` before and after).
- The simultaneous deploys both succeed and `db size` shows one database.
- Calling the function with a token from `<prefix>-scoreboard`, a repo outside the org, a wrong
  audience, or an expired token returns `denied` and creates nothing. Invoking `db-admin` with
  `aws ecs run-task` from the team deploy role is still refused (AccessDenied).
- Drop the secret only (`aws secretsmanager delete-secret …`), deploy: "needs a host", the
  database is untouched; `db create test-auto` repairs it.
- After teardown, no `db-provisioner` function or log group remains (SC-004).
