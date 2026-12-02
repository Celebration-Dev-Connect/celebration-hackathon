# Launchpad architecture

The Launchpad lets each hackathon team (4–5 teams, ~15 people, one day: Dec 12, 2026) put a web
app on the internet by pressing one button, with no AWS account, keys, or cloud knowledge. Every
team gets a public HTTPS URL, a private Postgres database, and logs. Afterwards the hosts delete
all of it with one command.

Everything lives in one AWS account (`ca-central-1`). Every resource is named with the event
prefix (`xmas26`) and carries one tag (`app=devconnect-hackathon-2026`). That tag is how cost is
tracked and how teardown proves it removed everything.

Full spec, plan, and contracts: [`specs/002-aws-launchpad/`](../specs/002-aws-launchpad/).

## The picture

```mermaid
flowchart LR
  subgraph GH["GitHub org: Celebration-Dev-Connect"]
    TPL["launchpad-template<br/>(template repo)"]
    REPO["Team repo<br/>xmas26-{team}<br/>Deploy workflow"]
    VARS[["Org Actions variables<br/>LAUNCHPAD_*"]]
    ORGREPO["celebration-hackathon<br/>(this repo: CLI, Terraform,<br/>scoreboard, template source)"]
  end

  subgraph AWS["AWS account · ca-central-1 · tag app=devconnect-hackathon-2026"]
    OIDC{{"IAM OIDC provider<br/>token.actions.githubusercontent.com"}}
    DEPLOYROLE["IAM role<br/>team-deploy"]
    ECR[("ECR<br/>xmas26/{team}")]
    SSM[("SSM parameters<br/>closed · held · last-image")]
    SM[("Secrets Manager<br/>launchpad/xmas26/{team}/database-url")]
    LAMBDA["Lambda<br/>db-provisioner"]

    subgraph VPC["Default VPC"]
      subgraph CLUSTER["ECS cluster launchpad-xmas26 (Fargate)"]
        APP["Express Mode service<br/>xmas26-{team}<br/>1 task · 0.25 vCPU · 512 MB"]
        SB["Express Mode service<br/>xmas26-scoreboard"]
        DBADMIN["db-admin<br/>one-off task"]
      end
      ALB["Express Mode shared ALB<br/>HTTPS URL per service"]
      RDS[("RDS Postgres 17<br/>db.t4g.micro · private<br/>one database + login per team")]
    end
    CW[("CloudWatch Logs<br/>/launchpad/xmas26/{team}")]
  end

  ORGREPO -- "publish-template" --> TPL
  TPL -- "create-repos" --> REPO
  ORGREPO -- "setup (Terraform)" --> AWS
  ORGREPO -- "setup" --> VARS
  VARS -.-> REPO

  REPO -- "1 · OIDC token (aud sts)" --> OIDC --> DEPLOYROLE
  REPO -- "2 · docker push" --> ECR
  REPO -- "3 · first deploy only:<br/>OIDC token (aud launchpad-db-provision)" --> LAMBDA
  LAMBDA -- "RunTask provision {team}" --> DBADMIN
  DBADMIN -- "CREATE ROLE / DATABASE" --> RDS
  DBADMIN -- "CreateSecret" --> SM
  REPO -- "4 · create/update service" --> APP
  APP -- "DATABASE_URL injected at start" --> SM
  APP --> RDS
  APP --> CW
  ALB --> APP
  ALB --> SB
  SB -- "host panel: restart, offline,<br/>reset db, logs" --> APP
  USERS(("Visitors")) --> ALB
```

## Two kinds of user

| Who | What they touch | How they authenticate |
|---|---|---|
| **Hosts** (2 people) | `npm run admin -- <command>` in this repo, and the scoreboard's host panel | Their own AWS profile on a laptop; the scoreboard uses its ECS task role |
| **Teams** (attendees) | Their own repo, `./launchpad` script, the **Deploy** button in GitHub Actions | GitHub only. AWS access is a short-lived OIDC role session inside the workflow. Nobody on a team ever has AWS credentials. |

## Lifecycle

### 1. Before the event (hosts, once)

| Step | Command | What it does |
|---|---|---|
| Bootstrap | `terraform apply` in `infra/bootstrap` | S3 state bucket (versioned, encrypted), the GitHub OIDC provider, and an `organizer` role this repo's workflows can assume. Run once per account. |
| Landing zone | `admin setup` | Terraform in `infra/landing-zone` (resources below). Then publishes the outputs as **org Actions variables** (`LAUNCHPAD_ROLE_ARN`, `LAUNCHPAD_CLUSTER`, `LAUNCHPAD_SUBNETS`, `LAUNCHPAD_DB_PROVISIONER`, …), and builds and pushes the `db-admin` and `paused` images. Idempotent. |
| Scoreboard | `admin deploy-scoreboard` | Builds the scoreboard (Next.js) and runs it as an Express service in the same cluster. It is the hosts' control panel and the projector leaderboard. |
| Template | `admin publish-template` | Pushes `launchpad/template/` to the `launchpad-template` repo: the Deploy workflow, the `./launchpad` CLI, `AGENTS.md` for AI coding agents, and Node / Python / bring-your-own starters. |
| Rehearse | `admin smoke-test` | Creates two throwaway teams from the template, deploys both for real, saves data, redeploys, checks isolation, the deploy role's limits, forged-token refusal, and tags, then cleans up. ~11 min. |

### 2. Event day: team onboarding

| Step | Command | What it does |
|---|---|---|
| Invite | `admin invite` | GitHub org invites for people registered in the scoreboard. |
| Repos | `admin create-repos` | One repo per team, `xmas26-<team>`, from the template; grants members push. Optionally pre-creates the database (`--no-db` leaves it to the first deploy). |
| Start | team runs `./launchpad init node\|python\|byo` | Copies a starter (a small app with a Dockerfile, tests, and a working Postgres table) into the repo root. |

### 3. Deploy (team presses the button)

The workflow is `workflow_dispatch` only (never on push), queued per repo (`concurrency`, no
cancellation), 25-minute timeout. `./launchpad deploy` triggers it and streams the result.

```mermaid
sequenceDiagram
  autonumber
  participant T as Team repo<br/>(GitHub Actions)
  participant STS as AWS STS
  participant SSM as SSM
  participant ECR as ECR
  participant SM as Secrets Manager
  participant L as db-provisioner<br/>(Lambda)
  participant ECS as ECS
  participant DB as db-admin task → RDS

  T->>T: derive team slug from repo name (xmas26-{team})
  T->>STS: AssumeRoleWithWebIdentity (GitHub OIDC, aud sts.amazonaws.com)
  STS-->>T: 1-hour session as team-deploy
  T->>SSM: Launchpad closed? app held offline by hosts?
  T->>T: setup files intact? run the starter's tests (fail → stop)
  T->>ECR: create repo if missing (tagged), buildx linux/amd64, push :{sha}
  T->>SM: DescribeSecret launchpad/xmas26/{team}/database-url
  alt first deploy (no secret)
    T->>T: request GitHub OIDC ID token, aud launchpad-db-provision (masked)
    T->>L: Invoke {idToken}
    L->>L: verify RS256 vs GitHub JWKS, iss, aud, exp, org id, repo → slug
    L->>ECS: RunTask db-admin, command fixed to ["provision", slug]
    ECS->>DB: advisory lock · CREATE ROLE · CREATE DATABASE · CreateSecret
    L-->>T: created / exists / needs-host / denied
  end
  T->>ECS: Create or Update Express Gateway service (image, DATABASE_URL secret, logs)
  T->>ECS: wait services-stable (≤10 min), then poll the URL for 200
  T-->>T: print LAUNCHPAD_URL, record last-image in SSM
```

Measured: first deploy ≈ 4.5–5 min (database step ≈ 50 s), redeploy ≈ 4 min.

### 4. During the event (hosts)

The scoreboard's **Launchpad panel** lists every team app (status, URL, last deploy, database size)
and can **Restart**, **Take offline** (swaps in the `paused` image and sets the SSM `held` flag so
deploys refuse), **Bring back**, **Reset database** (runs db-admin `reset`; typed confirmation),
and show **Logs**. The CLI has the same: `admin status`, `admin db create|reset|drop|size`.

### Pausing between rehearsal and the event

Used Dec 2 → Dec 10 to keep costs near zero without losing data:

1. `aws ssm put-parameter --name /launchpad/xmas26/closed --value true --overwrite` (deploys refuse).
2. `aws ecs delete-express-gateway-service` for every `xmas26-*` service. When the last one goes,
   ECS removes the shared load balancer. Images, secrets and team databases stay.
3. `aws rds stop-db-instance --db-instance-identifier launchpad-xmas26-db`. AWS starts a stopped
   database again by itself after 7 days.

To bring it back: `aws rds start-db-instance …` and wait for `available` (~5–10 min), then set
`closed` to `false`, then `admin setup` (idempotent; picks up landing-zone changes made since,
such as the scoreboard sign-in secrets), then `admin deploy-scoreboard`. The scoreboard gets a new URL: put it in
`event.json`, then `admin publish-template`. Teams redeploy with their Deploy button. Finish
with `admin smoke-test`.

### 5. After the event

`admin teardown --confirm xmas26` (or the **Teardown** workflow in this repo, which assumes the
`organizer` role) deletes every team service, image repo, log group, secret, and SSM parameter,
then `terraform destroy`s the landing zone, and fails if anything with the event tag remains. It
never touches GitHub: teams keep their repos and code. After teardown, deploys fail early with
"The Launchpad is closed".

## AWS resources

| Resource | Count | Purpose |
|---|---|---|
| ECS cluster `launchpad-xmas26` | 1 | All services and one-off tasks, Fargate only. |
| ECS **Express Mode** services | 1 per team + scoreboard | Express Mode provides the HTTPS endpoint, shared ALB, target group, and autoscaling config; we pin 1 task, 0.25 vCPU / 512 MB, health check `/`, port 8080. Rollout is canary with bake times set to 0 so redeploys take ~4 min instead of ~10. |
| ECR repos | `xmas26/<team>` per team; `launchpad/xmas26/{db-admin,paused,scoreboard}` | Images. Team repos are created by the deploy (tag required on create). |
| RDS Postgres 17 | 1 × `db.t4g.micro`, 20 GB, not public | Shared instance; one database and one login per team, `REVOKE ALL FROM PUBLIC`, so teams can't open each other's data. Master password is RDS-managed in Secrets Manager. |
| Secrets Manager | 1 per team (+ scoreboard) | `postgres://…?sslmode=require` connection string, injected as `DATABASE_URL` via ECS `secrets.valueFrom`. Teams never read it directly. |
| ECS task def `db-admin` | 1 | Node script: `create`, `provision`, `reset`, `drop`, `size`, `check-isolation`. The only thing that holds the master credential. Runs inside the VPC because the database isn't reachable from outside. |
| Lambda `db-provisioner` | 1 | Node 24, outside the VPC, no dependencies. Turns a verified GitHub token into "run db-admin `provision <team>`". |
| Security groups | `apps`, `db` | Apps: 8080 in from the VPC (ALB), all out. DB: 5432 in from the `apps` SG only. |
| SSM parameters | `/launchpad/xmas26/closed`, `/<team>/held`, `/<team>/last-image` | Kill switch, per-team hold, last deployed image (for bring-back). |
| CloudWatch Logs | per team, db-admin, Lambda | 7-day retention. |
| Networking | default VPC, public subnets | Tasks get public IPs to pull images and call APIs; no NAT gateway (cost). |

## Security model

| Principal | Can | Can't |
|---|---|---|
| `team-deploy` role (trust: GitHub OIDC, `sub` = `repo:Celebration-Dev-Connect/xmas26-*`) | Push to ECR `xmas26/*`; create/update Express services `xmas26-*`; pass the two team roles; write its own logs; read SSM flags; `DescribeSecret`; invoke `db-provisioner` | Read secret values, touch the scoreboard service (explicit deny), **`ecs:RunTask` at all** (explicit deny), IAM, delete anything |
| `db-provisioner` Lambda role | `RunTask` of the db-admin task definition in this cluster only; `DescribeTasks`; pass db-admin's roles; `DescribeSecret` | Read any secret value, other task definitions |
| `db-admin` task role | Read the RDS master secret; manage `…/database-url` secrets | Anything else |
| `task-execution` role (team apps) | Pull images, read `…/database-url` secrets at container start | Anything at runtime: team apps have **no** task role |
| `scoreboard-task` role | The panel's actions on `xmas26-*` services, run db-admin `reset`, read team logs | Its own service, IAM |

**Why the Lambda exists.** IAM can't constrain `RunTask` overrides, so a team that could start
`db-admin` could override its command (`reset other-team`) or environment and reach the master
credential. Instead the deploy role can never run tasks. On a first deploy the workflow sends the
Lambda a GitHub OIDC ID token minted for audience `launchpad-db-provision`. The Lambda verifies
it (RS256 against GitHub's JWKS; `iss`, `aud`, `exp/nbf/iat`; `repository_owner_id` = the org's
numeric id; `repository` = `Celebration-Dev-Connect/xmas26-<slug>`, not `scoreboard`), derives
the team only from that claim, and runs db-admin with a command it builds itself. Nothing else in
the request is read. `provision` is create-only under a per-team Postgres advisory lock: it never
drops or changes a password; if a database exists without its secret it stops and asks a host.

## Cost

Fixed: RDS micro + storage, a few cents of Lambda and Secrets Manager. Per running app: one
0.25 vCPU Fargate task plus its share of the Express ALB. Total for the event is tens of dollars;
the event tag feeds Cost Explorer.

## Where things live in this repo

| Path | What |
|---|---|
| `infra/bootstrap/` | Run-once Terraform (state bucket, OIDC provider, organizer role) |
| `infra/landing-zone/` | Everything above, one Terraform root |
| `infra/db-admin/` | The db-admin task (TypeScript, Docker) |
| `infra/db-provisioner/` | The Lambda (`index.mjs`, `token.mjs`) and tests |
| `infra/paused/` | The "paused by the hosts" placeholder image |
| `tools/launchpad-admin/` | The hosts' CLI (`npm run admin -- <command>`) |
| `launchpad/template/` | What every team repo starts as: Deploy workflow, `./launchpad`, `AGENTS.md`, starters |
| `scoreboard/` | The scoreboard and host panel (spec 001) |
| `specs/002-aws-launchpad/` | Spec, plan, research decisions, contracts, tasks, run records |
| `specs/005-pco-mock-api/` | The Practice Planning Center (below) |

### Optional add-on: the Practice Planning Center

Teams whose idea needs Planning Center data use a stand-in for PCO's API with an invented
church, from a separate public repo,
[`pco-practice-api`](https://github.com/Celebration-Dev-Connect/pco-practice-api).
`npx -y github:Celebration-Dev-Connect/pco-practice-api init` adds `pco-data/`, `PCO.md`, a
client and test, and two Dockerfile lines:
`COPY --from=ghcr.io/celebration-dev-connect/pco-practice-api:1 /pco /pco` and
`COPY pco-data /pco/data`. The `CMD` then starts through `/pco/with-pco`.

Inside the app's one container, the stand-in listens on `127.0.0.1:4010` only. Nothing about
the Launchpad changes: same task, same `$PORT`, same health check. If the stand-in dies, the
container exits, so ECS's health check catches it. The template's only change is an
`AGENTS.md` section pointing to it.
