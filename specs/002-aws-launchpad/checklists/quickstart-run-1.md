# Quickstart run 1: Scenario 9, automatic database provisioning (T086)

**Date**: 2026-11-30 · **Account**: event account, `ca-central-1` · **Template**: published from `679e26b`

## Setup

- `setup --yes`: 4 added (function, role, policy, log group), deploy role updated. Runtime
  `nodejs24.x` accepted in `ca-central-1`. Reserved concurrency 2 was refused (account limit 50,
  all must stay unreserved), so the function has none; see research R13.
- Org variable `LAUNCHPAD_DB_PROVISIONER = launchpad-xmas26-db-provisioner`; db-admin image rebuilt.

## Results

| Check | Result |
|---|---|
| First deploy with no database (node, python smoke teams) says "Created your team's database" | ✓ both; database step 48 s and 55 s (target < 2 min) |
| First deploy total | ✓ 262 s and 300 s (target < 10 min) |
| App saves a record | ✓ both |
| Redeploy says "Found your team's database", secret `VersionId` unchanged, record kept | ✓ both |
| Teams can't open each other's databases | ✓ |
| Deploy role: `ecs:RunTask` explicitly denied; `lambda:InvokeFunction` allowed on the provisioner only | ✓ (`simulate-principal-policy`) |
| Forged tokens (self-signed with GitHub's `kid`, wrong audience, expired, `xmas26-scoreboard`) → `denied`, nothing created | ✓ |
| Event tag on everything created | ✓ |
| Two simultaneous `provision` runs for a fresh team | ✓ exits 0/0, outputs `exists` + `created`, one database |
| Re-provision existing team | ✓ `exists`, secret version unchanged |
| Secret deleted, database kept → `provision` | ✓ exit 3 ("needs a host"), database untouched |
| `db create` repairs; `provision` afterwards | ✓ created secret; then `exists` |
| `provision scoreboard` | ✓ exit 2 (refused) |
| After teardown no function or log group remains | Not run (would destroy the live event). All four resources are in the landing-zone Terraform state, so teardown's destroy removes them. |

Smoke test: test path 11.4 min (target < 15), whole run 20.5 min with cleanup.

## Follow-ups

- The smoke test couldn't delete its GitHub repos: `gh` lacks the `delete_repo` scope
  (`gh auth refresh -h github.com -s delete_repo`). Leftover `xmas26-test-*` repos from this and
  earlier runs need deleting.

## Smoke test, 2026-12-11 (event eve, after the Dec 2 pause)

After restarting RDS, reopening deploys and re-running `admin setup` (one IAM policy change applied,
images re-pushed): every step passed for Node and Python — first deploy creates the database,
record saved, redeploy keeps URL and data, cross-team database access refused, deploy role can't
run tasks, forged tokens denied, everything tagged. Test path 14.3 min (target < 15), whole run
24.1 min. Only failure: deleting the two test repos (`delete_repo` scope still missing).
