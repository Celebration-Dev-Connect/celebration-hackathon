# Feature Specification: AWS Launchpad: One-Day Container Deploy Kit

**Feature Branch**: `002-aws-launchpad`

**Created**: 2026-11-28 · **Revised**: 2026-11-28 (AWS chosen; no hand-delivered secrets) · 2026-11-30 (automatic database provisioning)

**Status**: Draft

**Input**: User description: "An AWS containerized landing zone plus a template repo with skills, scripts, and a harness so teams can build a container, push it to the organizers' registry, deploy it, and get a URL for the day. Hosts support this route; teams may do their own thing with limited help. Figure out how to get secret values onto participants' machines. Tear it all down afterwards."

> 2026 theme display name: **"Follow the Star"** (the kit itself is theme-neutral).

## Clarifications

### Session 2026-11-28

- Q: If a team's app needs to save data, where should that data live on the Launchpad? → A: One small shared managed Postgres server in the landing zone, with one database (and its own login) per team. The connection string reaches each app automatically at deploy. The scoreboard (spec 001) uses the same server.
- Q: What kind of web address should each team's app get? → A: The address AWS generates automatically (no domain is owned). It's shared as a link and QR code from the deploy run summary, the scoreboard, and the attendee phone view.
- Q: How long should team apps stay live after the event before teardown? → A: Until the organizer decides. Teardown is never automatic. It is run on demand with one button (a manually triggered workflow that asks for confirmation) or one documented command.
- Q: Can a team deploy more than one container? → A: No, exactly one container per team. The database is already separate (the shared Postgres), so the frontend and API are served from the same app. Teams with a multi-container design combine them or demo from localhost.
- Q: Should attendees be able to try deploying before event day? → A: No. Attendees can deploy on event day only (team repos are created at team formation), and before then they only get a pre-event checklist. Organizers (and their AI assistant) MUST be able to stand up the landing zone early and test it end to end as often as needed, without affecting event day.

### Session 2026-11-28 (resource visibility and management)

- Q: On event day, where should hosts see the state of every team's app at once? → A: A Launchpad panel inside the scoreboard's host admin screen (spec 001). The scoreboard gets read-only AWS permission, limited to the event's tagged resources. The AWS console and the status command remain for anything deeper.
- Q: How should a host restart a team's app, take it offline, or reset its database during the event? → A: With buttons in the scoreboard's Launchpad panel (Restart, Take offline / Bring back, Reset database). The scoreboard gets only those limited permissions, for team apps and team databases only.
- Q: How should the organizer keep an eye on AWS cost? → A: Budget alert emails at $25, $50 and $100, with cost tracking turned on for the event's tag so AWS Billing shows this event's spend. No cost display is built into the scoreboard.
- Q: How should a team see its own app's logs when debugging, without AWS access? → A: `./launchpad logs` opens the path to the team's scoreboard page. Active DevConnect members sign in there to view recent redacted logs. Hosts use the existing Launchpad panel after host sign-in.

### Session 2026-11-28 (participant workflow)

- Q: When a team's repo is created, how do they choose what to start from? → A: One template repo with a one-step setup. The team runs `./launchpad init`, or asks their AI assistant, and picks Node, Python, or "bring my own". The chosen starter ends up at the repo root and the rest is removed. "Bring my own" keeps only the deploy setup, the AI instructions, and a sample `Dockerfile`.
- Q: How should teams run their app on their own laptop while developing, given it needs a database? → A: When no `DATABASE_URL` is set, the starters automatically use a built-in local database that needs no install, and the same code uses the real database when deployed. Teams who want something else can set their own `DATABASE_URL`, for example to a Postgres they install themselves, or change the setup entirely.
- Q: At team formation, how should team repos be created and members added? → A: One organizer command reads the team list (names + GitHub handles) from the scoreboard. It creates each `xmas26-<team>` repo from the template, gives members push access, and records each repo link in the scoreboard. The scoreboard never holds a GitHub key.
- Q: Can teams bring code written before the event, and how does it get into their team repo? → A: Yes, it's allowed, but the team copies it into their team repo themselves (or manages their own bring-my-own stack). The Launchpad builds no import tooling and assumes every team repo is a copy of the template with its deploy setup intact.
- Q: Should every push to `main` deploy automatically, or should deploying be manual? → A: Always manual. A deploy only happens when the team starts it, either with the "Run workflow" button on GitHub or by their AI assistant through the GitHub command line (`gh`). Pushing code never deploys. The "auto-deploy" milestone is replaced by "tests guard the deploy".
- Q (organizer note): Which AI tools does the kit support? → A: Bring your own AI. No AI subscriptions or keys are provided, and teams may hand-code everything. The kit's agent instructions are tool-neutral, in `AGENTS.md`, expecting Claude Code, GitHub Copilot, or Codex but working with any coding agent. Tool-specific files are only thin pointers to `AGENTS.md`.

### Session 2026-11-30 (automatic database provisioning)

- Q: Should a team's database be created automatically, or only when a host runs a command? → A: Automatically. A team's first deploy creates its database and login if they don't exist yet, so no host step is needed and a missed or failed host step never blocks a deploy. The host commands (`create-repos`, `db create`) still create databases ahead of time and remain the manual fallback.
- Q: What may automatic provisioning do? → A: Only create the deploying team's own database, and only when it's missing. It never resets, drops, renames, or changes the password of any database, including the team's own, and a team's deploy can never create, see, or change another team's database. Resetting stays a host action (FR-016).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Beginner team gets a live URL (Priority: P1)

A team's repo is created from the Launchpad template in the DevConnect GitHub org. They push their
code, then start a deploy: they click "Run workflow" on GitHub, or ask their AI assistant to "deploy
this" (it uses the GitHub command line). Pushing alone never deploys. A few minutes later the
deploy run prints a public HTTPS URL (an AWS-generated address, shown with a QR code) they can open on their phones. **Nobody on the team ever
handles an AWS key.**

**Why this priority**: "It's live!" is the most memorable moment for a beginner, and the deploy
route is the one the hosts support.

**Independent Test**: From a laptop with only git (and optionally the `gh` CLI), create a repo from
the template, push, and open the printed URL on a phone.

**Acceptance Scenarios**:

1. **Given** a team repo created from the template, **When** the deploy runs, **Then** the app is
   built, stored in the event registry, deployed, and its URL is shown in the run summary.
2. **Given** a deployed app, **When** the team pushes a change and deploys again, **Then** the new
   version is live at the same URL.
3. **Given** a build fails or the app doesn't respond on `$PORT`, **Then** the run fails with a
   plain-language message and a hint.

---

### User Story 1b - Team sets up its repo in one step (Priority: P1)

Right after team formation, a team opens its new repo and runs `./launchpad init` (or tells their
AI assistant "set us up with the Python starter"). It asks: Node, Python, or bring my own? The
chosen starter lands at the repo root, the unused starters are removed, and the change is
committed. The team can deploy immediately.

**Independent Test**: Create a repo from the template, run init three times in fresh copies (Node,
Python, bring-my-own), and deploy each. The two starters deploy as-is. Bring-my-own deploys once a
trivial app is added to its sample `Dockerfile`.

**Acceptance Scenarios**:

1. **Given** a fresh team repo, **When** the team runs init and picks Python, **Then** only the
   Python starter remains at the root, and the deploy setup and AI instructions are untouched.
2. **Given** the team picks "bring my own", **Then** the repo keeps the deploy setup, AI
   instructions, and a commented sample `Dockerfile` explaining the `$PORT` contract.
3. **Given** init already ran, **When** it runs again, **Then** it says the repo is already set up
   and changes nothing.
4. **Given** an AI assistant is asked to set the repo up, **Then** it runs the same init step
   rather than inventing its own layout.

---

### User Story 2 - Organizer sets up and tears down (Priority: P1)

Chase runs one setup command the week before that creates the event's shared AWS resources, all
tagged, in one region, plus a deploy permission that only repos in the DevConnect org matching the
event's naming pattern can use. After the event, one teardown command removes every resource and
the permission.

**Independent Test**: Run setup, deploy two test team repos, run teardown, and confirm nothing with
the event tag remains and the test repos can no longer deploy.

**Acceptance Scenarios**:

1. **Given** an AWS account with admin access, **When** setup runs, **Then** shared resources and
   the deploy permission are created, and re-running setup changes nothing.
2. **Given** a repo outside the org or not matching the naming pattern, **When** it tries to
   deploy, **Then** AWS refuses it.
3. **Given** the organizer starts teardown (button or command) and types the confirmation word,
   **When** it runs, **Then** no tagged resources remain and the deploy permission is gone.
4. **Given** nobody starts teardown, **Then** everything stays running. Nothing is deleted
   automatically, and the budget alert remains the only automatic safeguard.

---

### User Story 2b - Organizer tests the landing zone before event day (Priority: P1)

While building the kit, Chase (working with an AI assistant) stands up the landing zone and runs a
smoke test whenever he wants. The test creates a throwaway test team, deploys both starter apps
through the same path a real team uses, checks that each URL responds, saves a record, redeploys,
confirms the record survived, confirms the test team can't reach another team's database, and then
removes only the test team's apps, database, and repos. The landing zone stays up.

**Why this priority**: You're the only AWS person. The rehearsal on Dec 10 and event day depend on
knowing this works well beforehand.

**Independent Test**: Run the smoke test twice in a row on a fresh landing zone. Both runs pass,
and afterwards no test-team resources remain.

**Acceptance Scenarios**:

1. **Given** a landing zone is up, **When** the organizer runs the smoke test, **Then** it reports
   pass/fail for each step (build, deploy, URL responds, data saved, data survives redeploy, other
   team's database refused) in plain language.
2. **Given** the smoke test finished (pass or fail), **Then** its test-team resources are removed
   and the landing zone and any real team resources are untouched.
3. **Given** test repos use a reserved test prefix, **Then** they can deploy before event day,
   while attendee team repos are only created on the day.

---

### User Story 3 - App secrets without copying keys around (Priority: P2)

A team whose app needs a secret (e.g. their own LLM API key) adds it as a GitHub Actions secret on
their repo. The deploy passes it into the running app as an environment variable, and it never
appears in code or logs.

**Acceptance Scenarios**:

1. **Given** a repo secret `OPENAI_API_KEY` (or any name in the template's allow-list pattern),
   **When** deployed, **Then** the app can read it as an environment variable.
2. **Given** a secret is set, **When** the run logs are viewed, **Then** its value is masked.

---

### User Story 4 - Any coding agent can drive the kit, and so can a human (Priority: P2)

Teams bring their own AI: Claude Code, GitHub Copilot, Codex, or none at all. The template's
`AGENTS.md` is the single, tool-neutral set of instructions: the `$PORT` contract, how to run
locally, how to set up with `launchpad init`, how to deploy and wait for the URL with the GitHub
command line, how to sign in to read logs, and how to read common errors. Every
instruction is a command a human could type, so an all-human team follows the same steps from the
quickstart handout.

**Acceptance Scenarios**:

1. **Given** the repo open in an AI coding tool, **When** the user asks to deploy, **Then** the
   assistant follows the kit's instructions and reports the URL or a plain-language failure.
2. **Given** the same repo opened in Claude Code, GitHub Copilot, and Codex in turn, **When** each is
   asked to "set this up with the Node starter and deploy it", **Then** each follows `AGENTS.md`
   (runs `launchpad init`, starts the deploy through the GitHub command line, reports the URL).
3. **Given** a team with no AI tool, **When** they follow the quickstart handout, **Then** they can
   do everything an agent can, using git, the GitHub website, and the kit's commands.

---

### User Story 5 - Bring any stack (Priority: P2)

Any repo with a valid `Dockerfile` serving on `$PORT` deploys the same way. Teams who skip the
Launchpad entirely (localhost, their own cloud) remain eligible for every award. The deploy
milestones accept any public host as evidence.

### User Story 6 - Saved data survives redeploys (Priority: P1)

A team's app saves sign-ups to its database. After a redeploy or a crash-restart, the sign-ups are
still there. The team never set up a database, and no host had to either: their first deploy
created it, and the connection string was already in their app's environment.

**Independent Test**: Deploy the starter app, save a record through its demo form, redeploy, and
confirm the record is still shown.

**Acceptance Scenarios**:

1. **Given** a freshly deployed team app, **When** it reads `DATABASE_URL`, **Then** it connects to
   that team's own empty database.
2. **Given** saved data, **When** the app is redeployed or restarted, **Then** the data is intact.
3. **Given** Team A's database login, **When** it tries to read Team B's database, **Then**
   access is refused.
4. **Given** a team whose database was never created (no host ran `create-repos` with databases,
   or it failed), **When** the team deploys for the first time, **Then** the deploy creates that
   team's database and login, the app starts with `DATABASE_URL` set, and the run says "Created
   your team's database".
5. **Given** a team whose database already exists and holds data, **When** it deploys again,
   **Then** the database, its data, and its connection string are left exactly as they were.
6. **Given** a deploy from Team A's repo, **Then** it can create only Team A's database. Nothing in
   Team A's repo or deploy run can cause another team's database to be created, reset, or changed.

### Edge Cases

- An app crashes on start: the deploy reports it didn't become healthy and shows the last log lines.
- A heavy app: each app has a small fixed CPU/memory size and one instance.
- Inappropriate content goes live on a team URL: either host takes it offline from the scoreboard
  in seconds. It stays offline through redeploys until a host brings it back.
- A repo with a Docker Compose file or several Dockerfiles: the deploy uses only the root
  `Dockerfile` and says so. Other services aren't deployed (the database is already provided).
- Venue internet is down: localhost demos are the fallback, and the scoreboard does not depend on AWS.
- Someone forks a team repo outside the org: the fork cannot deploy.
- A team pastes in an existing project and overwrites or deletes the deploy setup files: the deploy
  says which files are missing and how to restore them from the template.
- A member's GitHub handle is mistyped or their org invite is pending: repo creation reports it,
  the host fixes the handle in the scoreboard, and re-running the command adds them.
- Cost runaway: once budgets are enabled (FR-010), an alert emails the organizer, who decides
  whether to tear down. Until then the organizer watches `launchpad-admin status` and AWS Billing.
  Nothing shuts down automatically.
- A team fills or corrupts its database: hosts can reset that one team's database without
  touching others.
- The shared database is unreachable: team apps show their own error, and the scoreboard falls
  back to the laptop backup (spec 001, FR-029).
- Automatic database creation fails during a first deploy (e.g. the shared database is stopped
  between events): the deploy stops before starting the app, says in plain language that the
  database couldn't be created and to retry or ask a host, and leaves nothing half-made. A retry
  or a host's `db create` finishes the job.
- Two people on the same new team start a deploy at the same moment: exactly one database and one
  login are created, and both runs end up using the same connection string.
- A team is added mid-event (walk-ins): its first deploy creates its database; no host step is
  needed beyond creating the repo.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: One contract for deployable apps: a `Dockerfile` that serves HTTP on `$PORT`
  (default 8080), with a health path of `/` returning 2xx. Each team repo deploys **exactly one**
  container. The database is provided separately (FR-013).
- **FR-002a**: The template MUST be a single repo with a one-step setup (`./launchpad init`, also
  runnable by any coding agent following `AGENTS.md`) offering Node, Python, or bring-my-own. It moves the chosen starter to
  the repo root, removes the unused ones, commits the result, and refuses to run twice.
  Bring-my-own keeps only the deploy setup, AI instructions, and a commented sample `Dockerfile`.
- **FR-002**: The template MUST include two starter apps (Node/TypeScript and Python), each
  serving its pages and its API from the one container, that meet the contract and show a festive hello page from the theme. Starters MUST NOT contain deliberate bugs
  (Constitution VIII: a first-timer's starter must just work).
- **FR-003**: Deploys MUST be done by automation in the team's GitHub repo, using short-lived AWS
  credentials issued to that repo (OIDC). No AWS keys are handed to participants.
- **FR-004**: The deploy MUST build remotely, so participants don't need Docker installed.
- **FR-005**: Each team repo MUST get one stable HTTPS URL for the day: the address AWS generates,
  not a custom domain. It MUST stay the same across redeploys.
- **FR-005a**: The deploy run summary MUST show the URL as a link and a QR code. Hosts MUST be able
  to record each team's URL in the scoreboard so it appears as a link and QR code on the projector
  and attendee phone view.
- Q: How long should team apps stay live after the event before teardown? → A: Until the organizer decides. Teardown is never automatic. It is run on demand with one button (a manually triggered workflow that asks for confirmation) or one documented command.
- Q: Can a team deploy more than one container? → A: No, exactly one container per team. The database is already separate (the shared Postgres), so the frontend and API are served from the same app. Teams with a multi-container design combine them or demo from localhost.
- Q: Should attendees be able to try deploying before event day? → A: No. Attendees can deploy on event day only (team repos are created at team formation), and before then they only get a pre-event checklist. Organizers (and their AI assistant) MUST be able to stand up the landing zone early and test it end to end as often as needed, without affecting event day.
- **FR-006**: Deploys MUST only ever start manually: from the "Run workflow" button on GitHub or
  from the GitHub command line (e.g. `gh workflow run deploy`), which is what coding agents use per `AGENTS.md`. A
  push MUST NEVER trigger a deploy, and the template MUST NOT include an auto-deploy option. The
  command-line route MUST be able to wait for the run to finish and print the URL or the failure.
- **FR-006a**: The deploy MUST run the team's tests first if a test command is defined, and stop
  with a clear message if they fail. A team with no tests deploys normally.
- **FR-007**: Repo secrets matching the template's naming rule MUST reach the app as environment
  variables and never be printed.
- **FR-008**: The kit MUST provide a status command and a logs command that directs people and AI
  agents to the team page where an active DevConnect member can sign in and read logs.
- **FR-008a**: The landing zone MUST give the scoreboard (spec 001) a **limited** AWS permission,
  restricted to team apps and team databases. It may list team apps (address, running state, last
  deploy time, health), read recent logs and database size, and do exactly three things: restart a
  team app, take a team app offline or bring it back, and reset a team database. It MUST NOT be able
  to deploy code, create or delete infrastructure, change permissions, touch the scoreboard's own
  service or database, or run teardown.
- **FR-008c**: Team logs require an active DevConnect GitHub member session on the scoreboard (spec 001, FR-020c). To limit harm:
  the shared database MUST NOT be reachable from the internet (only from apps inside the landing
  zone), the scoreboard MUST mask database connection strings and common secret-key formats by pattern (it
  can't read team secrets, so it can't mask by exact value), and the quickstart
  handout and `AGENTS.md` MUST tell teams to keep secrets and personal data out of logs. The deploy
  run MUST also print the last log lines when an app fails to start.
- **FR-008b**: A team app taken offline by hosts MUST stay offline even if the team redeploys, until
  a host brings it back. The team's deploy run MUST say the app is held offline by the hosts.
- **FR-009**: Setup MUST create all shared resources tagged, in one region, and be safe to re-run.
- **FR-009a**: Teardown MUST be on demand only and MUST NEVER run automatically or on a schedule.
  It MUST be startable two ways: a one-click manually triggered workflow in the organizer's repo
  that requires typing a confirmation word, and one documented command from a laptop. Either way
  it removes every event resource, all team databases, and the deploy permission.
- **FR-009c**: Teardown MUST NOT touch GitHub. Participants stay in the org, and team repos stay as
  they are, editable, so teams can keep building after the event. Once the deploy permission is
  removed, a deploy attempt MUST fail with a friendly message: "The hackathon Launchpad is closed.
  Your code is still yours. Run it locally or deploy it anywhere you like."
- **FR-009b**: Before deleting anything, teardown MUST list what it will delete and offer an
  optional final export of the scoreboard data.
- **FR-010**: Each app MUST have a fixed small size. Setup MUST support budget alert emails to the
  organizer at $25, $50 and $100 of monthly spend, plus cost tracking for the event tag so AWS
  Billing can show the event's spend. These sit behind an on/off setting that starts **off**, because
  the account is a linked account and AWS Budgets must first be enabled from the payer account
  (which the organizer owns and will do later). Turning the setting on and re-running setup MUST
  create them. Cost is not shown in the scoreboard: AWS cost data lags
  by hours, and the alerts are the reminder to run teardown.
- **FR-011**: The kit MUST include a one-page quickstart handout and AI-agent instructions
  in a single tool-neutral `AGENTS.md`.
- **FR-011a**: `AGENTS.md` MUST be the only source of agent instructions. Any tool-specific file
  (e.g. `CLAUDE.md`, `.github/copilot-instructions.md`) MUST only point to `AGENTS.md` and contain
  no instructions of its own. The kit MUST be verified with Claude Code, GitHub Copilot, and Codex.
- **FR-011b**: The kit MUST NOT require any AI tool, subscription, or API key. Every step in
  `AGENTS.md` MUST also be in the quickstart handout as a command or click a person can do by hand.
- **FR-012**: Organizers MUST be able to create all team repos in one command that reads the teams
  and members' GitHub handles from the scoreboard (spec 001). For each team it creates
  `xmas26-<team-slug>` from the template, gives every listed member push access, and writes the
  repo link back to the scoreboard. It is safe to re-run: existing repos are kept, and newly added
  members or teams are added.
- **FR-012b**: Teams MAY bring code written before the event. They copy it into their team repo
  themselves; there is no import tool. The deploy setup assumes the repo is a copy of the template:
  the deploy workflow, AI instructions, and `launchpad` files MUST stay in place, and the deploy
  MUST fail with a clear message ("deploy setup files were removed or changed; restore them from
  the template") if they're missing.
- **FR-012c**: Organizers MUST have an invite command that reads the scoreboard's people list,
  sends a GitHub org invite to everyone with a username who is not yet in the org, and writes each
  person's GitHub status back to the scoreboard (invited / in org / username not found). It is safe
  to re-run any time: before the event as usernames arrive, and at check-in for walk-ins.
- **FR-012d**: Using the Launchpad deploy pipeline requires a GitHub account in the org, either your
  own or a teammate's (pairing on one laptop is fine). Team members without GitHub are skipped by
  repo creation with a note ("no GitHub username: pair with a teammate or add one later") and
  added on a re-run once they have one. Teams that don't use the Launchpad need no GitHub at all
  and may demo from a laptop.
- **FR-012a**: The command MUST report any member it couldn't add (unknown handle, org invite not
  accepted), suggest running the invite command (FR-012c, which owns sending invites), and keep
  going with everyone else. The team slug comes
  from the team name (lowercase, hyphens) and MUST be unique.
- **FR-013**: The landing zone MUST include one small shared managed Postgres server, with one
  database and one login per team, limited to that team's database, plus one for the scoreboard.
  Team databases are created automatically (FR-013a). Hosts MUST also be able to create them ahead
  of time (`create-repos`, `db create`), and the two ways MUST produce the same result.
- **FR-013a**: Automatic database provisioning. When a team deploys and its database doesn't exist
  yet, the deploy MUST create it (database, login limited to it, and the stored connection string)
  before starting the app, with no host action. Provisioning MUST:
  - create only, and only when missing: if the database exists it is left untouched (no reset, no
    password change, same connection string), and it MUST NEVER reset, drop, or rename anything;
  - be limited to the deploying team's own database, decided by the repo's verified identity, not
    by anything the team can edit in the repo or the run, so no team can create, read, or change
    another team's database or the scoreboard's;
  - never expose the database server's admin credential to the deploy run, the team, or its logs;
  - be safe to run twice at once for the same team (one database results);
  - tag what it creates with the event tag so teardown removes it (FR-009a, SC-004);
  - add no more than 2 minutes to a first deploy, and nothing to later deploys beyond an existence
    check.
- **FR-013b**: The deploy run MUST say whether it created the team's database or found it already
  there. If creation fails, the deploy MUST stop with a plain-language message (retry, or ask a
  host to run `db create <slug>`) and print no credentials.
- **FR-014**: Each deployed team app MUST receive its own database connection string as
  `DATABASE_URL` without the team handling the credential.
- **FR-015**: Both starter apps MUST demonstrate saving and reading a record using `DATABASE_URL`.
- **FR-015a**: Each starter MUST run locally with one command and no database install. When
  `DATABASE_URL` is unset, it uses a built-in local database (for Node, an in-process Postgres such
  as PGlite; the Python equivalent is chosen in `/speckit-plan`), stored in a git-ignored local
  folder. The same app code MUST work unchanged against the real Postgres when deployed.
- **FR-015b**: Setting `DATABASE_URL` locally (e.g. to a Postgres the team installed) MUST override
  the built-in database. Teams are free to replace the local setup; the starter README and AI
  instructions explain how, and host help for custom setups is best-effort.
- **FR-016**: Organizers MUST be able to reset a single team's database. Teardown MUST delete the
  database server and all data.
- **FR-017**: The kit MUST include an end-to-end smoke test, runnable by the organizer or their AI
  assistant at any time, that exercises the real team path (repo from template → deploy → URL →
  database save → redeploy → data intact → cross-team access refused) with a throwaway test team.
  The test team's database MUST NOT be created ahead of time, so the first deploy proves automatic
  provisioning (FR-013a), and the redeploy proves the existing database is left untouched.
  It cleans up only its own resources.
- **FR-018**: Test teams MUST use a reserved name prefix that the deploy permission accepts.
  Attendee team repos MUST be created only on event day, at team formation.
- **FR-019**: The kit MUST include a one-page pre-event checklist for attendees: GitHub account,
  org invite accepted, git installed, and "AI is bring-your-own and optional: if you have Claude
  Code, GitHub Copilot, Codex, or another coding agent, set it up; if not, you can hand-code, or
  team up with someone who has one". No deploys before the event.

### Key Entities

- **Event Landing Zone**: the tagged shared resources (registry, runtime, networking, deploy permission).
- **Team Repo**: DevConnect org repo from the template; its identity is the only deploy credential.
- **Team App**: one per team repo: URL, current image version, running state, last deploy time,
  health; readable by the scoreboard's Launchpad panel.
- **Team Database**: one per team on the shared Postgres server: name, login limited to it,
  connection string delivered to the app. Created automatically by the team's first deploy, or
  ahead of time by a host; only ever reset or dropped by hosts.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A first-time user goes from repo to live URL in under 10 minutes with only the handout.
- **SC-002**: A redeploy of a small change is live in under 5 minutes.
- **SC-003**: Zero AWS access keys are distributed to participants.
- **SC-004**: After teardown, zero resources with the event tag remain (checked the next day).
- **SC-005**: AWS cost stays under $25 for event day plus roughly $3–4 per extra day kept live,
  with budget alert emails at $25, $50 and $100 once budgets are enabled (FR-010). Until then,
  cost is checked by hand in AWS Billing.
- **SC-006**: Every team that wants a live URL has one by lunch (1:00 PM).
- **SC-006b**: Zero event-day deploys fail because a team's database was missing, and no host has
  to run a database command for any team to deploy. A first deploy that creates the database still
  meets SC-001.
- **SC-006a**: A first-time user runs the chosen starter locally, saves a record, and sees it after
  restarting, in under 5 minutes from `launchpad init`, with only git and Node or Python installed.
- **SC-007**: The smoke test passes on three separate days before Dec 12, including the Dec 10
  rehearsal, in under 15 minutes per run.

## Assumptions

- AWS account: the organizer's existing account (shared with the RIZN app, separated by the event
  tag), region `ca-central-1` (plan research R0).
- Runtime: ECS Express Mode, confirmed available in `ca-central-1` (plan research R0/R1). AWS App
  Runner closed to new customers on 2026-04-30.
- Team repos live in the `Celebration-Dev-Connect` GitHub org. People sign up by RSVP (Planning
  Center Online Groups or Discord) or walk in, so GitHub usernames are not collected at sign-up.
  Usernames are collected early (Discord thread or a message to a host) where possible, with the rest
  at check-in. The invite command (FR-012c) sends org invites from the scoreboard's people list.
- Attendees bring laptops with git. Public URLs are fine for one day, and apps hold no sensitive data.
- Teams may still use any other hosted database they bring themselves. Files written inside the
  container are temporary and lost on redeploy.
- Out of scope: per-team database servers, custom domains per team, automatic milestone
  detection.
