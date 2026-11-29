# Research: Hackathon Scoreboard

**Feature**: `001-hackathon-scoreboard` · **Date**: 2026-11-29 · Resolves the unknowns in
[plan.md](plan.md)'s Technical Context. The constitution's Build Constraints already fix the stack
(the RIZN app's), so most entries here are about *how* to use it.

## R1. App shape: reuse the RIZN app's skeleton

- **Decision**: One Node 24 process: **Express 5** serves `/api`, `/theme` assets, and mounts **Next.js
  16** for the pages. TypeScript throughout, **Drizzle** + **PostgreSQL 17**, Zod for request
  validation. Same layout and conventions as `rizn-fear-factor` (`src/server`, `src/app`, `src/lib`).
- **Rationale**: Constitution Build Constraints, and it's proven at a live church event. Pieces worth
  adapting: the crew passcode session, `usePoll`, server-clock countdowns, the big-screen layout, the
  `Reveal` component, and `ConfirmDialog`.
- **Alternatives**: SvelteKit or a single static page with an API (a new stack to learn for two
  hosts); SQLite (constitution says Postgres, and the Launchpad already gives us a database).

## R2. Live updates: polling, not sockets

- **Decision**: Clients poll a cheap **revision** endpoint. Every write bumps one `revision` counter;
  `GET /api/state?rev=N` returns `304`-like `{unchanged: true}` when nothing changed, else the full
  view. Intervals: projector **1 s**, host admin **2 s**, attendee phones **5 s**, all with back-off on
  errors.
- **Rationale**: Meets FR-016 (≤ 2 s) and FR-020b (≤ 10 s) with ~20 clients. It's simple to run
  behind Express Mode's load balancer (no sticky sessions or long-lived connections) and matches
  RIZN, whose constitution chose polling for a bad church network.
- **Alternatives**: SSE/WebSockets (load balancer idle timeouts, reconnect logic, harder to test).

## R3. Scoring: derive points, store only facts

- **Decision**: Awards store **facts** (team, milestone/challenge/bonus, reason, time, undone).
  Completion order and points are **computed** by a pure function over the non-undone awards: order =
  position among a milestone's non-undone awards sorted by `(createdAt, id)`, multiplier from
  settings, `round(base × multiplier)`. Totals are sums. Tie-break for rank = earliest time a team
  reached its current total.
- **Rationale**: Undo and recalculation (FR-007) come for free and can never drift. One pure module is
  trivially unit-testable against SC-003's "matches a hand calculation". Same-second races (edge case)
  resolve by the database's insert order (`id`).
- **Alternatives**: Storing computed points (needs a fix-up on every undo, and a bug leaves totals
  wrong).

## R4. Celebrations: an event feed with a client-side queue

- **Decision**: Each milestone/challenge/bonus award writes an **event** row (`id`, kind, award id).
  The projector keeps `lastEventId` in memory, polls for events after it, and plays them through a
  **client-side queue**, one at a time, in id order (FR-018). On page load it starts from the current
  max id, so a reload never replays history (FR-020). Undone awards still in the queue are dropped
  when the next poll shows them undone. Host **Skip/Replay** are short-lived `projector_command` rows
  the projector polls for (FR-019).
- **Rationale**: Deterministic, survives reconnects (it catches up from `lastEventId`), and no server
  push is needed.
- **Alternatives**: Server-driven animation timing (a fragile coupling between server and screen).

## R5. Sound on a projector (browser autoplay)

- **Decision**: The projector page opens with a full-screen **"Tap to start the show"** card. One click
  unlocks audio for the session (browsers block unprompted sound). Mute and reduced-motion are host
  settings mirrored to the projector (FR-019), and the projector also respects
  `prefers-reduced-motion`. Sounds are short MP3/OGG files from the theme pack, preloaded once.
- **Rationale**: This is the only reliable cross-browser way to play sound. It's one click at 9:00 AM
  during setup (Constitution VII: nobody operates the projector after that).

## R6. Theme packs

- **Decision**: `themes/<id>/theme.json` + `themes/<id>/catalog.json` + `themes/<id>/assets/*`,
  chosen by the `THEME` env var (default `default`). `theme.json` holds display strings keyed by
  neutral ids, palette, fonts, sound/art filenames, award categories, bonus types, and challenge
  presets. `catalog.json` holds the starting milestones (neutral id, name, category, base points,
  hint, level). It's validated with Zod at startup; a missing display value falls back to the neutral
  name (FR-013). A shipped `default` theme has no holiday wording (SC-007). Assets are served from
  `/theme/assets/*` and bundled in the image, so everything works offline (FR-027).
- **Rationale**: Folder-in-repo was the clarified answer (Q2, session 1), and it's the same pattern as
  RIZN's `src/content/`.
- **Catalog seeding**: on first start (or on host "reload catalog from theme"), catalog rows are
  upserted into the `milestone` table. Admin edits win afterwards (FR-013b).

## R7. Host passcode and sessions

- **Decision**: One shared passcode (`SCOREBOARD_PASSCODE`, from the Launchpad secret, research R0 of
  spec 002). Signing in sets a **signed, HTTP-only cookie** for 24 h (RIZN's crew pattern). The
  machine API used by `launchpad-admin` accepts an `X-Host-Passcode` header instead (FR-001a).
  Attempts are rate-limited (10/min per IP). There are no accounts (FR-024).
- **Rationale**: Constitution II. Proven at RIZN.

## R8. Hosting and the backup laptop

- **Decision**:
  - **Event day**: an Express Mode service `xmas26-scoreboard` in the Launchpad cluster, deployed by a
    new organizer command **`launchpad-admin deploy-scoreboard`**. It builds the image locally (Docker),
    pushes it to `launchpad/xmas26/scoreboard`, and creates/updates the service with
    `scoreboard-execution` (secrets) and `scoreboard-task` (panel permissions) roles. It uses the same
    fast-rollout setting as team apps.
  - **Backup laptop**: `compose.yml` (app + `postgres:17-alpine`), started with `docker compose up`.
    Move data with **Export** (JSON download) on AWS → **Import** on the laptop (FR-029).
- **Rationale**: Team deploys are explicitly denied the scoreboard service, so it needs its own
  organizer path. Compose is the constitution's default shape and needs no internet.
- **Note**: The scoreboard's URL is generated (`xm-<id>…`). After the first deploy, put it in
  `event.json` and run `publish-template` before creating team repos (spec 002 lesson).

## R9. Launchpad panel and public logs

- **Decision**: Server-side **AWS SDK v3** (`@aws-sdk/client-ecs`, `-ssm`, `-cloudwatch-logs`) using
  the task role's credentials. If no credentials are found (laptop), the panel returns
  `{available: false}` (FR-032).
  - **Restart**: `UpdateService --force-new-deployment`.
  - **Take offline**: set SSM `held=true`, then `UpdateExpressGatewayService` with the paused image
    (keeping env and secrets).
  - **Bring back**: image from SSM `last-image`, then `held=false`.
  - **Reset database**: `RunTask` of db-admin `reset <slug>`, wait, then Restart (spec 002 finding).
  - Every action is recorded in `panel_action`.
  - **Logs** (`FilterLogEvents`, last 200 lines) are served on the public `GET /api/teams/:slug/logs`.
- **Masking (FR-020c)**: the scoreboard deliberately **cannot read** team secrets (spec 002 IAM), so
  it can't mask by exact value. It redacts by **pattern** instead: `postgres(ql)?://user:password@…` →
  `postgres://***@…`, plus common key shapes (`sk-…`, `ghp_…`, `AKIA…`). Combined with the "logs are
  public" warnings, this covers the realistic leaks.

## R10. Testing

- **Decision**:
  - **Unit (Vitest)**: the scoring engine, ceremony state machine, theme loader/fallbacks, log
    redaction.
  - **Integration (Vitest + PGlite)**: real Postgres semantics in-process (as in the Launchpad's Node
    starter), so API tests run in CI with no Docker. Covers award/undo/recalculate, scoring close,
    passcode gate, export → import round trip, and the admin API for `launchpad-admin`.
  - **End-to-end (Playwright)**: projector updates ≤ 2 s after an award; celebrations queue without
    overlap; reload doesn't replay; the phone admin flow fits a phone viewport.
- **Rationale**: Constitution Development Workflow ("each commit leaves things working"), and the
  failures that would embarrass us are scoring errors and projector glitches.
