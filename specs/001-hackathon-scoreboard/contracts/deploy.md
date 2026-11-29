# Contract: deploying the scoreboard

Team deploys are denied the scoreboard's service (spec 002 IAM), so the scoreboard has its own
organizer path. Both routes run the same image.

## AWS (event day): `npm run admin -- deploy-scoreboard`

A new `launchpad-admin` command (organizer laptop, admin credentials, Docker running):

1. Build `scoreboard/` → push `launchpad/<prefix>/scoreboard:<git sha>` (ECR repo from Terraform).
2. Create or update Express service `<prefix>-scoreboard` in the Launchpad cluster:
   cpu 512 / memory 1024 (the Next.js server needs more than a team app), min/max 1, health
   `/healthz`, `PORT=8080`, `THEME=<theme>`, and secrets `DATABASE_URL` ←
   `launchpad/<prefix>/scoreboard/database-url`, `SCOREBOARD_PASSCODE` ←
   `launchpad/<prefix>/scoreboard/passcode`. Execution role `scoreboard-execution`, task role
   `scoreboard-task`, network = apps subnets + apps security group, event tag, fast rollout.
3. Wait until healthy and print the URL. **First time only**: write it to
   `tools/launchpad-admin/event.json → scoreboardUrl`, then `publish-template` (spec 002).

Environment the app reads: `PORT`, `DATABASE_URL`, `SCOREBOARD_PASSCODE`, `SESSION_SECRET`
(derived from the passcode if unset), `THEME`, `LAUNCHPAD_PREFIX`, `LAUNCHPAD_CLUSTER`,
`AWS_REGION`, `LAUNCHPAD_PAUSED_IMAGE`, `LAUNCHPAD_DB_ADMIN_TASK`, `LAUNCHPAD_SUBNETS`,
`LAUNCHPAD_APPS_SG`. The Launchpad variables are optional: without them the panel says
"unavailable".

## Backup laptop: `docker compose up`

`scoreboard/compose.yml`: `app` (same image, built locally) + `db` (`postgres:17-alpine`), with
`SCOREBOARD_PASSCODE` and `THEME` from `scoreboard/.env`. No internet needed. Move data with
Export on AWS → Import on the laptop (FR-029).
