# Contract: team deploy workflow (`.github/workflows/deploy.yml`)

Lives in every team repo (from the template). **Trigger: `workflow_dispatch` only.** There is no
`push` trigger, ever (FR-006).

## Inputs

None. It deploys the commit at the head of the branch it was run on (normally `main`).

## Configuration (GitHub organization Actions **variables**, set by `launchpad-admin setup`)

| Variable | Example |
|---|---|
| `LAUNCHPAD_PREFIX` | `xmas26` |
| `LAUNCHPAD_REGION` | `ca-central-1` |
| `LAUNCHPAD_ROLE_ARN` | `arn:aws:iam::<acct>:role/launchpad-xmas26-team-deploy` |
| `LAUNCHPAD_EVENT_TAG` | `app=devconnect-hackathon-2026` |
| `LAUNCHPAD_EXECUTION_ROLE_ARN`, `LAUNCHPAD_INFRA_ROLE_ARN`, `LAUNCHPAD_APPS_SG`, `LAUNCHPAD_SUBNETS` | from Terraform outputs |

These are not secrets. **There are no organization secrets.** Team secrets are repo secrets named
`APP_*` (see [data-model.md](../data-model.md)).

## Steps (in order, each failing with a plain-language message)

1. **Closed?** If SSM `/launchpad/<prefix>/closed` is `true`, or role assumption fails after
   teardown → stop: *"The hackathon Launchpad is closed. Your code is still yours: run it locally
   or deploy it anywhere you like."* (FR-009c)
2. **Setup files intact**: `launchpad`, `.launchpad/manifest.json`, `AGENTS.md`, and this workflow
   exist, else stop: *"Deploy setup files were removed or changed: restore them from the
   template."* (FR-012b). Also stop if `init` was never run.
3. **Held?** If SSM `/launchpad/<prefix>/<team>/held` is `true` → stop: *"Your app is held offline
   by the hosts. Talk to Chase or Caleb."* (FR-008b)
4. **Tests**: run `manifest.testCommand` if set; failure stops the deploy: *"Tests failed, so
   nothing was deployed."* (FR-006a)
5. **Build** with `docker buildx` from the root `Dockerfile` (one container, FR-001); notice if a
   compose file is present (it's ignored).
6. **Push** to ECR `<prefix>/<team>:<sha>`, creating the repo with the event tag on first deploy.
7. **Database** (FR-013a/b): look up the team's database secret (`DescribeSecret`). Found → print
   *"Found your team's database."* Missing → request a GitHub OIDC ID token for the audience
   `launchpad-db-provision` (masked with `::add-mask::`, never echoed), invoke the
   [`db-provisioner`](db-provisioner.md) function with it (`--cli-read-timeout 300`), print its
   `message`, and continue only on `created` or `exists` (then look the secret up again for its ARN).
   Any other status stops the deploy before the app is touched. The workflow still never starts a
   task itself (team repos can't run tasks, see [aws-iam.md](aws-iam.md)).
8. **Deploy**: create or update the Express service `<prefix>-<team>` (cpu 256, memory 512, min/max
   1, health `/`, `PORT=8080`, `APP_*` env, `DATABASE_URL` secret, log group
   `/launchpad/<prefix>/<team>`, event tag), then wait for it to be healthy (timeout 10 min).
   Record SSM `last-image`.
9. **Summary**: write to the run summary the URL as a link, a text QR code (`qrencode -t UTF8`), the
   commit, and a link to the logs (built from `manifest.scoreboardUrl`, the single source for the scoreboard address). On an unhealthy deploy: *"Your app didn't start: is it listening
   on $PORT?"* plus the last 40 log lines (FR-008c). The previous revision keeps serving.

## Outputs

- Run summary (above). Job output `url` for agents: `gh run view <id> --json jobs` or
  `./launchpad deploy` prints it.
- Concurrency group `deploy-<repo>` with `cancel-in-progress: false`. Deploys queue and never
  overlap.
