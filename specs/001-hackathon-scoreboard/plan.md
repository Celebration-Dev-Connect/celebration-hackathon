# Implementation Plan: Hackathon Scoreboard: Host Admin & Live Projector Leaderboard

**Branch**: `001-hackathon-scoreboard` | **Date**: 2026-11-29 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/001-hackathon-scoreboard/spec.md`

## Summary

A single Node 24 app, built like the RIZN app (Express 5 + Next.js 16, Drizzle + PostgreSQL 17), with
four screens:

- **`/screen`**: the projector leaderboard, with automatic, queued celebrations.
- **`/host`**: the phone-first host admin, behind one shared passcode, covering people, teams,
  scoring, challenges, ceremony, data, and the **Launchpad panel**.
- **`/`**: the attendee phone view, including team logs.
- **`/api/admin/*`**: the machine API `launchpad-admin` uses.

Points are never stored. They're derived from award facts by one pure scoring function, so undo and
recalculation are always right. Clients poll a revision counter (projector 1 s, phones 2–5 s), and
celebrations come from an event feed the projector plays through a client-side queue. All wording,
colors, and sounds come from a swappable **theme pack** folder (`christmas-2026` and a plain
`default`).

On event day it runs as the `xmas26-scoreboard` Express service in the Launchpad cluster, using the
shared Postgres and the two roles spec 002 already created. The backup is the same image under
Docker Compose on a laptop, with Export/Import between them.

Details: [research.md](research.md) · [data-model.md](data-model.md) · [contracts/](contracts/) ·
[quickstart.md](quickstart.md)

## Technical Context

**Language/Version**: TypeScript on Node 24

**Primary Dependencies**: Express 5, Next.js 16 / React 19, Drizzle ORM, `pg`, Zod 4, `cookie-parser` +
`cookie-signature`, `qrcode`, AWS SDK v3 (`client-ecs`, `client-ssm`, `client-cloudwatch-logs`); tests:
Vitest, `@electric-sql/pglite`, Playwright

**Storage**: PostgreSQL 17: the Launchpad's shared RDS on AWS (database `xmas26_scoreboard`, created
by spec 002 setup), or `postgres:17-alpine` in Docker Compose on the backup laptop

**Testing**: Vitest unit (scoring engine, ceremony, theme loader, log redaction); Vitest integration on
PGlite (API end to end, no Docker); Playwright e2e (projector timing, celebration queue, phone
admin)

**Target Platform**: Linux container (ECS Express Mode, `linux/amd64`) or Docker Compose on a laptop;
browsers: projector laptop (Chrome/Edge), host and attendee phones (iOS Safari, Android Chrome)

**Project Type**: Web application (single process serving API + pages)

**Performance Goals**: projector reflects an award ≤ 2 s (SC-002); host awards a milestone ≤ 15 s from
opening admin (SC-001); check-in ≤ 30 s per person (SC-004)

**Constraints**: offline-capable on the laptop with all theme assets bundled (FR-027); one shared
passcode, no accounts (FR-024); theme-neutral code and schema (FR-012); projector needs no touching
after the 9:00 audio unlock (SC-006, Constitution VII)

**Scale/Scope**: ~15 people, 4–8 teams, ~300 awards, ~20 concurrent clients, 1 day (plus rehearsal)

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-checked after Phase 1 design.*

| Principle | How this plan complies | Status |
|---|---|---|
| I. Community Over Code | Fellowship bonuses have no race multiplier; side prizes; no GitHub needed to compete; celebrations for 2nd place too | ✅ |
| II. KISS | One process; Postgres only; polling instead of sockets; points derived not stored; one passcode, no accounts | ✅ |
| III. Humans Verify, Software Celebrates | Hosts award by hand; celebrations play automatically; one-tap undo | ✅ |
| IV. Disposable | Lives in the tagged Launchpad; data is names + GitHub usernames only; export then teardown | ✅ |
| V. Own Stack + Own AI | n/a to participants; the app reuses the RIZN stack | ✅ |
| VI. Theme Is a Costume | Neutral ids/schema/API; theme pack folder; `default` theme proves it (SC-007) | ✅ |
| VII. Two Hosts Can Run It | Phone-first admin; Launchpad panel so Caleb never needs AWS; projector runs itself | ✅ |
| Build Constraints | RIZN stack; laptop backup offline; projector-first; celebrations queue; rehearsal scenario | ✅ |
| Development Workflow | Tasks committed one at a time with Conventional Commits (scope `scoreboard`) | ✅ |

**Post-design re-check**: still passes. Additions beyond the RIZN baseline are the AWS SDK clients
(needed for the panel the hosts asked for) and PGlite in tests (no runtime footprint).

## Project Structure

### Documentation (this feature)

```text
specs/001-hackathon-scoreboard/
├── plan.md · research.md · data-model.md · quickstart.md
├── contracts/   # http-api.md, theme-pack.md, deploy.md
└── tasks.md     # /speckit-tasks
```

### Source Code (repository root)

```text
scoreboard/
├── package.json · tsconfig.json · next.config.ts · drizzle.config.ts · vitest.config.ts · playwright.config.ts
├── Dockerfile · compose.yml · .env.example
├── drizzle/                     # generated migrations
├── themes/
│   ├── default/                 # theme.json, catalog.json, assets/ (plain, no holiday wording)
│   └── christmas-2026/          # The Star Board: wording, palette, sounds, art; catalog from docs/challenges.md
├── src/
│   ├── server/
│   │   ├── index.ts             # migrate → load theme → seed catalog → Next + Express
│   │   ├── app.ts · config.ts
│   │   ├── db/                  # schema.ts, client.ts, migrate.ts
│   │   ├── theme/               # loader + Zod schema + fallbacks
│   │   ├── domain/              # scoring.ts (pure), ceremony.ts (pure), redact.ts (pure)
│   │   ├── services/            # people, teams, awards, challenges, winners, data (export/import/reset), launchpad (AWS)
│   │   ├── middleware/          # hostAuth (cookie or X-Host-Passcode), rateLimit, errors
│   │   └── routes/              # public.ts, host.ts, admin/*.ts
│   ├── app/                     # Next pages
│   │   ├── page.tsx             # attendee phone view (+ /teams/[slug])
│   │   ├── screen/              # projector: leaderboard, ticker, countdowns, open firsts, QR, celebration queue
│   │   └── host/                # sign-in, people, teams, award, challenges, ceremony, data, launchpad
│   ├── components/              # Leaderboard, Celebration, CelebrationQueue, Countdown, Ticker, Reveal, ConfirmDialog
│   └── lib/                     # usePoll, api client, useServerClock, theme hooks
└── tests/
    ├── unit/                    # scoring, ceremony, theme, redact
    ├── integration/             # API on PGlite
    └── e2e/                     # Playwright

tools/launchpad-admin/src/commands/deploy-scoreboard.ts   # new organizer command (contracts/deploy.md)
infra/landing-zone/scoreboard.tf                          # ECR repo for the scoreboard image
```

**Structure Decision**: The scoreboard is its own package in `scoreboard/`, standalone like
`infra/db-admin`, because Next.js has its own build. Its deploy command and ECR repo live with the
Launchpad tooling it depends on. The root CI gains a scoreboard job.

## Complexity Tracking

| Addition | Why needed | Simpler alternative rejected because |
|---|---|---|
| AWS SDK in the app (panel) | Hosts chose a panel inside the scoreboard (spec 002 clarification) so Caleb never needs AWS | A separate ops page duplicates auth and UI; CLI-only leaves Caleb out |
| Event feed + client queue for celebrations | FR-017/018/020: ordered, never overlapping, no replays on reload | Animating from state diffs loses order and replays on reload |
| PGlite in tests | Real Postgres semantics in CI without Docker | Mocking the database misses constraint and ordering bugs that matter for scoring |
