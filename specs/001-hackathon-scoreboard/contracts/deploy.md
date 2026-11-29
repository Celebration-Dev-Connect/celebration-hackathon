# Contract: deploying the scoreboard

Team deploys are denied the scoreboard's service (spec 002 IAM), so the scoreboard has its own
organizer path. Both routes run the same image.

## AWS (event day): `npm run admin -- deploy-scoreboard`

The `launchpad-admin` command runs on the organizer laptop with event AWS credentials and Docker.
It requires the database secret and the GitHub App client secret. See the [deployment
instructions](../../../scoreboard/README.md#deploy-to-aws) and [GitHub App
checklist](../../003-member-log-access/quickstart.md).

1. Build `scoreboard/` → push `launchpad/<prefix>/scoreboard:<git sha>` (ECR repo from Terraform).
2. Create or update Express service `<prefix>-scoreboard` in the Launchpad cluster:
   cpu 512 / memory 1024 (the Next.js server needs more than a team app), min/max 1, health
   `/healthz`, `PORT=8080`, `THEME=<theme>`, `SCOREBOARD_AUTH_MODE=hosted`, and the configured
   GitHub org, client ID, callback URL, and host IDs. ECS injects the database URL, GitHub client
   secret, session-signing key, and Launchpad sync token from `launchpad/<prefix>/scoreboard/*`.
   Execution role `scoreboard-execution`, task role
   `scoreboard-task`, network = apps subnets + apps security group, event tag, fast rollout.
3. Wait until healthy and print the URL. Keep the GitHub App callback and the origin configured in
   `tools/launchpad-admin/event.json` aligned. Publish the team template after verification.

Environment names are listed in [the scoreboard sample config](../../../scoreboard/.env.example).
The Launchpad settings are optional. Without them, the panel is unavailable.

## Backup laptop: `docker compose up`

`scoreboard/compose.yml`: `app` (same image, built locally) + `db` (`postgres:17-alpine`), with
`SCOREBOARD_AUTH_MODE=offline`, plus `SCOREBOARD_PASSCODE` and `THEME` from `scoreboard/.env`.
No internet needed after building the image. Move data with
Export on AWS → Import on the laptop (FR-029).
