# Contract: Launchpad ⇄ Scoreboard (spec 001)

Two directions. The **scoreboard owns** these endpoints (spec 001 FR-001a, FR-020c, FR-030–032).
The Launchpad commands call them, and the scoreboard calls AWS with the limited role defined here.

## 1. Scoreboard admin API used by `launchpad-admin`

Base `${scoreboardUrl}/api/admin`, header `X-Host-Passcode: <passcode>`. JSON. `401` on a wrong
passcode.

| Method & path | Body / response |
|---|---|
| `GET /people` | `[{ id, displayName, githubUsername?, githubStatus, checkedIn, teamId? }]` |
| `PATCH /people/:id/github-status` | `{ githubStatus: "invited" \| "in-org" \| "not-found" }` → `204` |
| `GET /teams` | `[{ id, slug, name, memberIds, repoUrl?, appUrl? }]` |
| `PATCH /teams/:id/launchpad` | `{ repoUrl?, appUrl? }` → `204` |

## 2. Public logs endpoint used by `./launchpad logs` and agents

`GET ${scoreboardUrl}/api/teams/:slug/logs?lines=200` (no passcode, FR-020c) → `text/plain`, newest
last. The scoreboard masks any team database connection string. `404` if the team has never
deployed.

## 3. AWS permissions granted to the scoreboard task role (`launchpad-<prefix>-scoreboard-task`)

Exactly these, all limited to `<prefix>-*` names / `launchpad/<prefix>/*` paths, except for the
scoreboard's own service (FR-008a):

| Need | Actions |
|---|---|
| List and describe team apps | `ecs:ListServices`, `ecs:DescribeExpressGatewayService`, `ecs:DescribeServices` |
| Restart | `ecs:UpdateService` with `forceNewDeployment` (team services only) |
| Take offline / Bring back | `ecs:UpdateExpressGatewayService` (team services only), `iam:PassRole` (task execution role only), `ssm:GetParameter`, `ssm:PutParameter` on `/launchpad/<prefix>/*/held` and `…/last-image` |
| Reset database | `ecs:RunTask` on the `db-admin` task definition only, `iam:PassRole` for its roles; **then restart the team's app** (the Restart action) because starters create their tables on startup, and an app left running after a reset answers 500 (measured) |
| Logs and database size | `logs:FilterLogEvents` on `/launchpad/<prefix>/*`; database size comes from a `pg_database_size` query over the scoreboard's own database login, which db-admin grants `pg_read_all_stats` when it creates the `scoreboard` database (no CONNECT on team databases is needed) |

**Not granted**: creating or deleting services, ECR, IAM changes, Secrets Manager reads of team
secrets, or anything touching `<prefix>-scoreboard` itself. Any action not listed above is denied.

## 4. Scoreboard deployment

The scoreboard runs as Express service `<prefix>-scoreboard` in the landing zone (spec 001 FR-027),
with `DATABASE_URL` from `launchpad/<prefix>/scoreboard/database-url`, its task role from §3, and
`SCOREBOARD_PASSCODE` from `launchpad/<prefix>/scoreboard/passcode`, both injected through the
**`scoreboard-execution`** role. Team apps' execution role is explicitly denied
`launchpad/<prefix>/scoreboard/*` ([aws-iam.md](aws-iam.md)), so no team can inject the passcode
into its own app. Its build and deploy are planned in spec 001.
