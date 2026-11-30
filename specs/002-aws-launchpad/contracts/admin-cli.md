# Contract: organizer CLI `launchpad-admin`

Lives in this repo at `tools/launchpad-admin`. Run with `npm run admin -- <command>` (Node 24, `tsx`).
It needs `gh` signed in as an org owner and `aws` signed in with admin rights (or the organizer role).
Event settings come from `tools/launchpad-admin/event.json` (`prefix`, `eventTag`, `region`,
`org`, `scoreboardUrl`). Commands that synchronize people or teams read `LAUNCHPAD_SYNC_TOKEN`
from the environment.

Every command is **safe to re-run**, prints what it did per item (`✓ / – skipped / ✗ reason`), and
exits non-zero if any item failed.

| Command | Does | Spec |
|---|---|---|
| `setup` | `terraform apply` for the landing zone, publish the paused image, set the org Actions variables, check the OIDC subject format. | FR-009, FR-010, US2 |
| `publish-template` | Push `launchpad/template/` to `Celebration-Dev-Connect/launchpad-template` and mark it a template repo. | FR-002, FR-002a |
| `invite` | Read scoreboard people; for each with a username not in the org → send an org invite; write `githubStatus` back. | FR-012c |
| `create-repos [--team <slug>]` | Read scoreboard teams; create `<prefix>-<slug>` from the template; grant members `push`; create the team database (`db create`); write `repoUrl` back. Members without GitHub are skipped with a note. | FR-012, 012a, 012d |
| `db create\|reset\|drop\|size <slug>`, `db check-isolation <a> <b>` | Start the `db-admin` ECS task and wait for it. `check-isolation` passes only if team A's login is refused by team B's database. `reset` asks for the team slug again to confirm. | FR-013, FR-016 |
| `status [--sync-urls]` | Table of every team: repo, last deploy, URL, health, held, database size. `--sync-urls` writes each live URL to the scoreboard as the team's `appUrl`. | FR-008, FR-005a |
| `smoke-test [--keep]` | Full real-path test with a throwaway `<prefix>-test-<rand>` team: create repo **without** a database → `init node` → first deploy creates the database (run says "Created") → redeploy says "Found" → → URL 200 → save a record → redeploy → record still there → cross-team database access refused → repeat for `python` → clean up (unless `--keep`). Prints pass/fail per step and total time. | FR-017, SC-007 |
| `teardown --confirm <word>` | Set `closed=true`; list everything tagged and offer a scoreboard export; then delete Express services, ECR repos, secrets, log groups, SSM params, and run `terraform destroy` for the landing zone. **Never touches GitHub.** Verifies nothing tagged remains. | FR-009a/b/c |

The **teardown button** is `.github/workflows/teardown.yml` in this repo: `workflow_dispatch` with a
required `confirm` input that must equal the event prefix. It runs `teardown --confirm` using the
organizer role, restricted to the `main` branch and a `production` environment.
