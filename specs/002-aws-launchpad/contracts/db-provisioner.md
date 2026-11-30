# Contract: `db-provisioner` Lambda (FR-013a/b, research R13)

Creates a team's database on its first deploy. Called only by the team deploy workflow, only when
`launchpad/<prefix>/<team>/database-url` doesn't exist yet.

Function name: `launchpad-<prefix>-db-provisioner` · runtime `nodejs24.x` · timeout 300 s ·
no reserved concurrency (the account's limit is 50, and AWS refuses any reservation that leaves
fewer than 50 unreserved) · tagged with the event tag · log group
`/aws/lambda/launchpad-<prefix>-db-provisioner` (7-day retention, tagged).

## Input

```json
{ "idToken": "<GitHub Actions OIDC ID token, audience launchpad-db-provision>" }
```

Nothing else is read from the event. Any other field is ignored. In particular the team slug is
never an input.

## Token checks (all MUST pass, else `denied`)

| Claim | Rule |
|---|---|
| signature | RS256, key from `https://token.actions.githubusercontent.com/.well-known/jwks` by `kid` (cached per warm container) |
| `iss` | `https://token.actions.githubusercontent.com` |
| `aud` | `launchpad-db-provision` |
| `exp` / `nbf` / `iat` | valid now (60 s clock skew) |
| `repository_owner_id` | equals `ORG_ID` (env, from `event.json` `githubOrgId`) |
| `repository` | `^<org>/<prefix>-(<slug>)$`, slug passes the shared slug rule and isn't `scoreboard` |

## Environment (set by Terraform, never by the caller)

`PREFIX`, `ORG`, `ORG_ID`, `CLUSTER`, `TASK_DEFINITION` (db-admin), `SUBNETS`, `APPS_SG`,
`SECRET_PREFIX` (`launchpad/<prefix>/`).

## Behaviour

1. Verify the token, derive `slug`.
2. `DescribeSecret launchpad/<prefix>/<slug>/database-url` → found: return `exists`.
3. `RunTask` db-admin, launch type Fargate, the landing zone's subnets + apps SG, public IP on,
   `startedBy: db-provisioner`, override **only** `command: ["provision", "<slug>"]`.
4. Poll `DescribeTasks` every 5 s until stopped (≤ 270 s). Exit 0 → `created`; exit 3 →
   `needs-host`; anything else or timeout → `failed`.

The function logs the slug, the repository, the run id (`run_id` claim), and the result. It never
logs the token.

## Output

```json
{ "status": "created" | "exists" | "needs-host" | "failed" | "denied",
  "slug": "wise-men",
  "message": "plain-language sentence for the deploy run" }
```

| status | message (shown by the deploy) |
|---|---|
| `created` | "Created your team's database." |
| `exists` | "Found your team's database." |
| `needs-host` | "Your team's database needs a host to fix it. Ask Chase or Caleb to run `db create <slug>`." |
| `failed` | "Couldn't create your team's database just now. Run the deploy again, or ask a host." |
| `denied` | "This repo can't create a Launchpad database." (no detail about which check failed) |

## `db-admin provision <slug>` (new subcommand)

Strict create-only (contrast `create`, which repairs and may set a new password):

| State found (under `pg_advisory_lock`) | Action | Exit |
|---|---|---|
| database and secret exist | nothing | 0 (`exists`) |
| neither exists (login may exist from a dropped team) | create/reset login password only if the database is absent, create database + grants, create tagged secret | 0 (`created`) |
| secret exists, database missing | create database owned by the existing login; secret unchanged | 0 (`created`) |
| database exists, secret missing | nothing | 3 (`needs-host`) |
| `scoreboard` slug or invalid slug | nothing | 2 |

It never runs `DROP`, never `ALTER ROLE … PASSWORD` on a login whose database exists, and never
grants `pg_read_all_stats`.
