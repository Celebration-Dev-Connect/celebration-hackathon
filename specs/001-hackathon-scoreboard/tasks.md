---

description: "Task list for the Hackathon Scoreboard (The Star Board)"
---

# Tasks: Hackathon Scoreboard: Host Admin & Live Projector Leaderboard

**Input**: Design documents from `specs/001-hackathon-scoreboard/` ([plan](plan.md), [spec](spec.md),
[research](research.md), [data model](data-model.md), [contracts](contracts/),
[quickstart](quickstart.md))

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/

**Tests**: Included. The spec's success criteria need them (SC-002 timing, SC-003 "matches a hand
calculation", SC-006 no overlap), and the constitution's Development Workflow requires each commit to
leave things working. Unit tests use Vitest, integration tests use Vitest on PGlite, and end-to-end
tests use Playwright.

**Organization**: One phase per user story. Both P1 stories come first: **US2 (people and teams)
before US1 (awarding)**, because awards need teams.

**Commits**: Per the constitution (v2.3.0), commit after every task with a Conventional Commit that
names the task id, e.g. `feat(scoreboard): derive milestone order and points (T024)`. Push after
each phase and **check CI is green** before moving on.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependency on unfinished tasks)
- **[Story]**: US1–US10 from spec.md

## Path Conventions

All app paths are under `scoreboard/` (plan.md § Project Structure). Organizer tooling is under
`tools/launchpad-admin/`, and infrastructure under `infra/landing-zone/`.

---

## Phase 1: Setup (Shared Infrastructure)

- [X] T001 Create the `scoreboard/` package following plan.md § Project Structure: `package.json` (`"type": "module"`, Node `>=24 <25`, scripts `dev`, `build`, `start`, `typecheck`, `lint`, `test`, `test:integration`, `test:e2e`, `db:generate`, `db:migrate`), `tsconfig.json`, `next.config.ts`, and `src/{server,app,components,lib}`, `themes/`, `tests/{unit,integration,e2e}` folders. Copy conventions from `../rizn-fear-factor/package.json` and `tsconfig.json`
- [X] T002 Install dependencies in `scoreboard/package.json`: `express@^5`, `next@^16`, `react@^19`, `react-dom@^19`, `drizzle-orm`, `pg`, `zod@^4`, `cookie-parser`, `cookie-signature`, `qrcode`, `@aws-sdk/client-ecs`, `@aws-sdk/client-ssm`, `@aws-sdk/client-cloudwatch-logs`, `tsx`; dev: `typescript`, `vitest`, `@electric-sql/pglite`, `@playwright/test`, `drizzle-kit`, `eslint`, `eslint-config-next`, `prettier`, and the `@types/*` packages
- [X] T003 [P] Add `scoreboard/vitest.config.ts` with projects `unit` (`tests/unit/**`) and `integration` (`tests/integration/**`), plus `scoreboard/playwright.config.ts` (projects: desktop Chrome 1920×1080 "projector" and iPhone "phone"; `webServer` runs `npm run dev`)
- [X] T004 [P] Add `scoreboard/eslint.config.mjs` and `scoreboard/.prettierrc` matching `../rizn-fear-factor`
- [X] T005 [P] Add a `scoreboard` job to `.github/workflows/ci.yml`: `npm ci --prefix scoreboard`, then `lint`, `typecheck`, `test`, `test:integration` (PGlite, no Docker), and `build`

---

## Phase 2: Foundational (Blocking Prerequisites)

**⚠️ CRITICAL**: No user story work can begin until this phase is complete.

- [X] T006 Define the full Drizzle schema in `scoreboard/src/server/db/schema.ts` exactly per data-model.md: tables `settings` (single row; `multiplier_first`/`_second`/`_rest` defaults 1.5/1.25/1.0, `scoring_open` default true, `revision` bigint), `person` (`display_name` "1–60 chars, required", `github_username` `^[A-Za-z0-9-]{1,39}$` unique when set, `github_status` enum `none · entered · invited · in-org · not-found`, `checked_in`, `team_id`), `team` (`name` "1–40 chars, unique", `slug` `^[a-z0-9]([a-z0-9-]{0,38}[a-z0-9])?$` unique, `color` `#rrggbb`, `emoji`, `repo_url`, `app_url`), `milestone`, `challenge` (partial unique index: at most one `active = true`), `award` (`bigserial` id; kinds `milestone · challenge · bonus`; partial unique indexes on `(team_id, milestone_id)` and `(team_id, challenge_id)` where `undone_at is null`), `event`, `projector_command`, `award_winner`, `panel_action`
- [X] T007 Create `scoreboard/drizzle.config.ts`, generate the first migration into `scoreboard/drizzle/`, and write `scoreboard/src/server/db/migrate.ts` (applies migrations on boot) and `scoreboard/src/server/db/client.ts` (`pg` pool from `DATABASE_URL`, with TLS but no certificate check when the URL has `sslmode=require`, as in the Launchpad Node starter's `src/db.ts`)
- [X] T008 [P] Write `scoreboard/tests/helpers/db.ts`: an in-memory PGlite database with the migrations applied, a `drizzle-orm/pglite` instance, and a fresh database per test file
- [X] T009 Write `scoreboard/src/server/config.ts` (Zod-validated env: `PORT` default 8080, `DATABASE_URL`, `SCOREBOARD_PASSCODE` required, `SESSION_SECRET` optional (derived from the passcode if unset), `THEME` default `default`, and the optional `LAUNCHPAD_*` / `AWS_REGION` from contracts/deploy.md)
- [X] T010 Write the theme pack schema and loader in `scoreboard/src/server/theme/{schema.ts,load.ts}` per contracts/theme-pack.md: load `themes/<THEME>/theme.json` + `catalog.json`; validate with Zod; fail at startup with a message naming the bad field; a `display(kind, id, neutral)` helper that falls back to the neutral name (FR-013). Award categories must end with exactly one `most-points` (FR-023)
- [X] T011 [P] Unit-test the loader in `scoreboard/tests/unit/theme.test.ts`: a valid pack loads; a missing string falls back; an invalid color or a missing `most-points` fails with a clear message
- [X] T012 Create the plain `scoreboard/themes/default/` pack (`theme.json` with neutral wording, simple palette, `particle: "confetti"`, no sounds required; `catalog.json` with the **23** milestone ids (5 setup, 4 deploy, 6 build, 5 collaboration, 3 advanced), neutral names, categories, base points, and levels from `docs/challenges.md`; award categories `judges-pick`, `community-impact`, `collaboration`, `newcomer`, `best-sweater`, `door-prize` (randomDraw), `long-journey`, `most-points`)
- [X] T013 Write the revision helper in `scoreboard/src/server/services/revision.ts`: `bump(tx)` increments `settings.revision` inside the same transaction as every write (research R2)
- [X] T014 Write host auth in `scoreboard/src/server/middleware/hostAuth.ts` (accepts the signed `host` cookie or `X-Host-Passcode`, constant-time compare, `401` otherwise) and `scoreboard/src/server/middleware/rateLimit.ts` (10 sign-in attempts/min per IP), adapted from `../rizn-fear-factor/src/server/middleware/auth.ts`
- [X] T015 Write `scoreboard/src/server/app.ts` (Express: JSON body, cookie parser, `/healthz`, `/theme/assets/*` static from the theme folder, `/api` routers, errors as `{error}`, then the Next handler) and `scoreboard/src/server/index.ts` (migrate → load theme → seed catalog if empty → ensure the settings row → start Next + Express on `PORT`)
- [X] T016 Add host session routes in `scoreboard/src/server/routes/host.ts`: `POST /api/host/session` `{passcode}` → cookie, 24 h, `204`; `DELETE` signs out (contracts/http-api.md)
- [X] T017 [P] Write the client polling hook `scoreboard/src/lib/usePoll.ts` (adapted from RIZN: interval, back-off on errors, sends the last `rev`, keeps the previous view on `{unchanged: true}`) and the API client `scoreboard/src/lib/api.ts`
- [X] T018 Write `GET /api/state?rev=N` in `scoreboard/src/server/routes/public.ts` returning `{unchanged: true}` when the revision matches, else the full view shape from contracts/http-api.md (filled in by later stories; teams with zero totals for now)
- [X] T019 [P] Add the host shell UI in `scoreboard/src/app/host/{layout.tsx,page.tsx,SignIn.tsx}` (phone-first; sign-in; tab bar People · Teams · Score · Challenges · Ceremony · Data · Launchpad) and the theme hook `scoreboard/src/lib/theme.ts` (fetches `/theme`, sets CSS variables from the palette)
- [X] T020 [P] Integration-test the foundation in `scoreboard/tests/integration/foundation.test.ts`: `/healthz` 200; host routes 401 without a cookie or header and 200 with either; a wrong passcode 11 times in a minute gets 429; every write bumps `rev`

**Checkpoint**: The app boots against PGlite and Postgres with the default theme; hosts can sign in.

---

## Phase 3: User Story 2: Register people, check them in, form teams (Priority: P1)

**Goal**: People exist before teams, are checked in at the door, and teams are formed from them.

**Independent Test**: Quickstart Scenario 1: 12 people (3 without GitHub), 10 checked in, 2 walk-ins,
5 teams, all from a phone in under 5 minutes; teams appear on `/screen` at 0.

- [X] T021 [US2] Write `scoreboard/src/server/services/people.ts`: create/update/delete a person (`display_name` "1–60 chars, required"; `github_username` stripped of `@`, `^[A-Za-z0-9-]{1,39}$`, unique when set; setting a username sets `github_status = entered` unless already `invited`/`in-org`), `setGithubStatus`, `checkIn`, and list with filters `needs-username` · `not-checked-in` · `no-team` and name search
- [X] T022 [US2] Write `scoreboard/src/server/services/teams.ts`: create/update/delete a team (`name` "1–40 chars, unique"; `slug` derived with the Launchpad `slugify` rule and `^[a-z0-9]([a-z0-9-]{0,38}[a-z0-9])?$`, unique, `test-*` rejected; `color` `#rrggbb`; one emoji; 1–4 members chosen from people, each on at most one team; no GitHub username required (FR-001)); deleting a team with awards needs `confirm: true` and marks its awards undone first
- [X] T023 [US2] Add the people and teams routes in `scoreboard/src/server/routes/admin/people.ts` and `scoreboard/src/server/routes/admin/teams.ts` exactly per contracts/http-api.md, **including the `launchpad-admin` shapes** (`GET /people`, `PATCH /people/:id/github-status`, `GET /teams`, `PATCH /teams/:id/launchpad`) from spec 002's contracts/scoreboard-integration.md §1
- [X] T024 [P] [US2] Integration-test people and teams in `scoreboard/tests/integration/people-teams.test.ts`: validation limits, a duplicate username is refused, a walk-in is added and checked in in one call, a team with a member without GitHub is allowed, `test-*` slugs are refused, and the `launchpad-admin` routes work with `X-Host-Passcode`
- [X] T025 [US2] Build the host People screen `scoreboard/src/app/host/people/page.tsx`: search box, filters, "Add walk-in" (name + optional GitHub, checked in at once), one-tap Check in, a GitHub status chip, and a "no GitHub" flag; usable one-handed on a phone (FR-025)
- [X] T026 [US2] Build the host Teams screen `scoreboard/src/app/host/teams/page.tsx`: create a team from checked-in people without a team (multi-select, color swatches, emoji), edit, delete with ConfirmDialog
- [X] T027 [US2] Build the first projector view `scoreboard/src/app/screen/page.tsx` + `scoreboard/src/components/Leaderboard.tsx`: teams ranked (color, emoji, name, total, completed count), polling `/api/state` every 1 s; team names and totals ≥ 5% of screen height (SC-005); long team names shortened with an ellipsis (full name in host admin); a small "reconnecting…" indicator when polls fail, which clears when it catches up (spec edge cases)

**Checkpoint**: Teams exist and show on the projector at 0.

---

## Phase 4: User Story 1: Award a milestone and see the leaderboard update (Priority: P1) 🎯 MVP

**Goal**: A host awards a verified milestone from a phone; the projector shows the new total and rank within 2 s.

**Independent Test**: Quickstart Scenario 2: 60/50/40 for 1st/2nd/3rd, undo recalculates, duplicates
refused, totals match a hand calculation.

- [X] T028 [P] [US1] Write the pure scoring engine `scoreboard/src/server/domain/scoring.ts`: given milestones, challenges, awards and multipliers → each award's `order` (position among non-undone awards of the same milestone/challenge by `(createdAt, id)`) and `points` (`round(base × multiplier(order))`, or `bonus_points`), each team's total and completed count, and ranks (ties: earliest time the team reached its current total). No database access (research R3)
- [X] T029 [P] [US1] Unit-test the scoring engine in `scoreboard/tests/unit/scoring.test.ts`: 60/50/40/40 for base 40; undoing the 1st promotes the others; rounding (base 25 → 38/31); bonuses take no multiplier; negative corrections; same-timestamp ties resolve by id; rank ties break by who reached the score first; a 20-award scenario matches a hand-calculated table (SC-003)
- [X] T030 [US1] Write `scoreboard/src/server/services/awards.ts`: `awardMilestone(teamId, milestoneId)` (refuse if scoring is closed (423), hidden, or a duplicate non-undone award exists (409)), `undo(awardId)`, history; each write inserts an `event` row (for celebrations) and bumps `rev` in one transaction
- [X] T031 [US1] Add `POST /api/admin/awards`, `POST /api/admin/awards/:id/undo`, `GET /api/admin/awards` in `scoreboard/src/server/routes/admin/awards.ts`; extend `GET /api/state` with ranked totals, the ticker (last 8 non-undone awards with display labels), and `openFirsts` (milestones whose 1st or 2nd bonus is unclaimed) using `domain/scoring.ts`
- [X] T032 [P] [US1] Integration-test awarding in `scoreboard/tests/integration/awards.test.ts`: 60/50/40 via the API; a duplicate gets 409; undo recalculates and `/api/state` reflects it; a race (two awards created in the same transaction tick) orders by id
- [X] T033 [US1] Build the host Score screen `scoreboard/src/app/host/score/page.tsx`: pick a team → pick a milestone (grouped by category, showing the hint and "1st/2nd still open") → Award; a recent-awards list with Undo (ConfirmDialog); the whole flow is ≤ 3 taps after opening (SC-001)
- [X] T034 [US1] Add rank-change animation (FLIP) to `scoreboard/src/components/Leaderboard.tsx`, disabled under reduced motion (FR-014), and the ticker `scoreboard/src/components/Ticker.tsx` on `/screen`
- [X] T035 [P] [US1] Playwright test `scoreboard/tests/e2e/award-updates-screen.spec.ts`: with `/screen` open in one page and `/host/score` in another, an award changes the projector total within 2 s (SC-002)

**Checkpoint (MVP)**: A usable live scoreboard. Push, CI green, demo to Caleb.

---

## Phase 5: User Story 3: Theme pack (Priority: P1)

**Goal**: The Christmas 2026 look comes entirely from `themes/christmas-2026/`; swapping to `default` needs no code changes.

**Independent Test**: Quickstart Scenario 6.

- [ ] T036 [US3] Create `scoreboard/themes/christmas-2026/theme.json` from `docs/challenges.md` and `docs/event-plan.md`: app name "The Star Board", category names (🕯️ Prepare the Way, ⭐ Follow the Star, 🔨 The Carpenter's Workshop, 🐑 Shepherds Keeping Watch, 🎁 Gifts of the Magi), every milestone's display name, bonus types (Good Samaritan +25, Breaking Bread +10, Ugly Sweater +10, Go and Tell +20, First Fruits +25, Silent Night +10), challenge presets (Let It Snow, O Holy Night Mode, The Lost Sheep, No Room at the Inn, Advent Calendar, Hark! The Herald, Joy to the World), award categories in ceremony order (side prizes → Good Samaritan → Gift That Keeps Giving → The Magi's Choice → Grand Champion), strings, and palette; `catalog.json` identical in ids and points to the default theme
- [ ] T037 [P] [US3] Add `scoreboard/themes/christmas-2026/assets/`: night-sky background (webp), a display font (woff2, open license), and six short sounds (first, second, toast, countdown, reveal, champion; CC0 or similar, each under 200 KB); record sources and licenses in `scoreboard/themes/christmas-2026/assets/CREDITS.md`
- [ ] T038 [US3] Add `GET /theme` (public strings, palette, asset URLs) and apply theme strings everywhere UI text appears (`/screen`, `/host`, `/`) through `scoreboard/src/lib/theme.ts`; no hard-coded holiday wording in `src/` (FR-011/012)
- [ ] T039 [US3] Seed the catalog from the active theme on first start, and add `POST /api/admin/milestones/reload-from-theme` (`confirm: true`; rows with `edited = true` are listed and kept unless also confirmed) plus `PATCH /api/admin/milestones/:id` (sets `edited`) in `scoreboard/src/server/routes/admin/milestones.ts` (FR-003, FR-013b)
- [ ] T040 [P] [US3] Add a check `scoreboard/tests/unit/no-theme-words.test.ts` that fails if any file in `scoreboard/src/` contains words from the Christmas theme's display strings (FR-012), and an integration test that renders `/api/state` under both themes with identical totals (SC-007)

---

## Phase 6: User Story 4: Celebrations on the projector (Priority: P2)

**Goal**: 1st place gets a full-screen celebration, 2nd a banner, others a toast; they queue and never overlap; hosts can skip and replay.

**Independent Test**: Quickstart Scenario 3.

- [ ] T041 [US4] Add `GET /api/projector/events?after=ID` in `scoreboard/src/server/routes/public.ts`: events after `ID` with derived `level` (order 1 → `full`, grander if the milestone `level` is `big`; order 2 → `banner`; others and positive bonuses → `toast`; negative bonuses → `none`; undone → omitted) plus unexpired `projector_command`s (< 30 s old) and `maxId` (research R4)
- [ ] T042 [US4] Write the client queue `scoreboard/src/components/CelebrationQueue.tsx`: starts at the current `maxId` on load (no replays, FR-020), polls every 1 s, plays one at a time in id order (FR-018), drops undone items, handles `skip`/`replay` commands
- [ ] T043 [US4] Write `scoreboard/src/components/Celebration.tsx`: full-screen (5–8 s; team color, name, milestone display name, "+points", particle effect from the theme), banner (2–3 s), toast (corner, 4 s); themed sounds; static card under reduced motion; silent when muted (FR-017/019)
- [ ] T044 [US4] Add the "Tap to start the show" audio-unlock card to `scoreboard/src/app/screen/page.tsx` (preloads theme sounds; research R5), and mirror `muted`/`reducedMotion` from `/api/state`
- [ ] T045 [US4] Add projector controls to the host Score screen: mute, reduced motion, Skip current, Replay (pick a past award) → `PATCH /api/admin/settings` and `POST /api/admin/projector` in `scoreboard/src/server/routes/admin/settings.ts`
- [ ] T046 [P] [US4] Playwright test `scoreboard/tests/e2e/celebrations.spec.ts`: three awards within 2 s play full → banner → toast with no overlap; reload replays nothing; Skip ends the current one (SC-006)

---

## Phase 7: User Story 5: Bonus points and surprise challenges (Priority: P2)

**Goal**: Fellowship bonuses with no multiplier; one timed surprise challenge scored with multipliers.

**Independent Test**: Quickstart Scenario 4 (challenge and bonus parts).

- [ ] T047 [US5] Extend `scoreboard/src/server/services/awards.ts` with `awardBonus(teamId, bonusTypeId, points, reason)` (non-empty reason; `points ≠ 0` and between −500 and +500; defaults to the theme bonus type's points) and `awardChallenge(teamId, challengeId)` (challenge must be active; duplicate → 409; late awards allowed after time's up)
- [ ] T048 [US5] Write `scoreboard/src/server/services/challenges.ts` + routes `scoreboard/src/server/routes/admin/challenges.ts`: post from a preset or custom (`title`, `description`, `basePoints > 0`, `durationMin` 5–120), at most one active, end
- [ ] T049 [US5] Add the host Challenges screen `scoreboard/src/app/host/challenges/page.tsx` (presets from the theme, a timer picker, award buttons per team, End) and a bonus panel on the Score screen (bonus type picker, amount, required reason)
- [ ] T050 [US5] Show the active challenge with a countdown on `/screen` (`scoreboard/src/components/ChallengeCard.tsx`, themed "time's up" when it expires) and bonus reasons in the ticker
- [ ] T051 [P] [US5] Integration-test bonuses and challenges in `scoreboard/tests/integration/bonus-challenge.test.ts`: bonuses have no multiplier and need a reason; negative corrections never create a celebration event; challenge 1st/2nd multipliers; only one active challenge

---

## Phase 8: User Story 6: Countdowns, open firsts, and scoring close (Priority: P2)

**Goal**: A scoring-close countdown, the open-firsts panel, and scoring that locks at close.

**Independent Test**: Quickstart Scenario 4 (countdown and close parts).

- [ ] T052 [US6] Extend `scoreboard/src/server/services/settings.ts`: set `scoring_closes_at`, close or reopen scoring, and update the multipliers (`multipliers: {first, second, rest}`, each 1.0–3.0; FR-004); awards after `scoring_closes_at`, or while `scoring_open = false`, are refused with 423 "Scoring is closed" until reopened (FR-010)
- [ ] T053 [US6] Add `scoreboard/src/components/Countdown.tsx` (server-clock based, adapted from RIZN `useServerClock` + `Countdown`; prominent under 10 min; themed "scoring closed" label) and `scoreboard/src/components/OpenFirsts.tsx` on `/screen`
- [ ] T054 [US6] Add scoring-close controls to the host Score screen (time picker, Close now, Reopen with ConfirmDialog)
- [ ] T055 [P] [US6] Integration-test scoring close in `scoreboard/tests/integration/scoring-close.test.ts` and the open-firsts list after 1st and 2nd completions

---

## Phase 9: User Story 7: Awards ceremony and side prizes (Priority: P2)

**Goal**: Judged team awards, side prizes for people (including a random door-prize draw), and a step-by-step reveal ending with Most Points.

**Independent Test**: Quickstart Scenario 5.

- [ ] T056 [P] [US7] Write the pure ceremony state machine `scoreboard/src/server/domain/ceremony.ts`: steps in the theme's award-category order; each step has build-up → revealed; `most-points` last and computed from scoring (with a tie-break note); `back` and `reset`
- [ ] T057 [P] [US7] Unit-test it in `scoreboard/tests/unit/ceremony.test.ts`: order, back/reset, Most Points equals the leaderboard leader, tie-break flagged
- [ ] T058 [US7] Write `scoreboard/src/server/services/winners.ts` + routes `scoreboard/src/server/routes/admin/winners.ts`: set a judged winner (`teamId`), a side prize (`personId`), a random draw from checked-in people (redraw allowed), `POST /api/admin/winners/:id/reveal` to reveal **one side prize right now**, outside the ceremony (FR-022a, e.g. the door prize at lunch), `POST /api/admin/ceremony` `{start|next|back|reset}` (already-revealed side prizes are skipped); unrevealed winners never appear in `/api/state` (FR-022/023)
- [ ] T059 [US7] Build the host Ceremony screen `scoreboard/src/app/host/ceremony/page.tsx` (enter winners, Draw, a **Reveal now** button on each side prize, then Start / Next / Back with what the projector will show next)
- [ ] T060 [US7] Build the projector reveal `scoreboard/src/components/Reveal.tsx` (adapted from RIZN `Reveal`): build-up with drum-roll sound, then reveal with the champion celebration for Most Points; side prizes show the person and their team, both in the ceremony and when revealed alone mid-day; the random draw animates through checked-in names
- [ ] T061 [P] [US7] Integration-test winners in `scoreboard/tests/integration/ceremony.test.ts`: hidden until revealed; side prizes don't change points; the draw only picks checked-in people

---

## Phase 10: User Story 8: Rehearsal, export, import, reset, and hosting (Priority: P3)

**Goal**: Move data between AWS and the backup laptop, reset after rehearsal, and deploy the scoreboard to AWS.

**Independent Test**: Quickstart Scenario 9, plus `deploy-scoreboard` printing a healthy URL.

- [ ] T062 [US8] Write `scoreboard/src/server/services/data.ts` + routes `scoreboard/src/server/routes/admin/data.ts`: export `{schemaVersion: 1, exportedAt, settings, people, teams, milestones, challenges, awards, winners}`; import replaces event data in one transaction and refuses other `schemaVersion`s; reset (`confirm: "RESET"`) clears people, teams, awards, challenges, winners, events, and commands, keeping catalog, theme, and settings
- [ ] T063 [P] [US8] Integration-test data in `scoreboard/tests/integration/data.test.ts`: export → reset → import gives identical totals; reset keeps the catalog; a bad `schemaVersion` is refused
- [ ] T064 [US8] Build the host Data screen `scoreboard/src/app/host/data/page.tsx` (Export download, Import upload with confirm, Reset requiring typing `RESET`); remember when the last export happened and show a nudge on every host screen when it's been more than 30 minutes during the event, so a recent backup is always on hand (spec edge case)
- [ ] T065 [US8] Write `scoreboard/Dockerfile` (multi-stage like RIZN's: `npm ci`, `next build`, prune; runtime `node:24-alpine`, non-root, `PORT=8080`, `HEALTHCHECK /healthz`, `CMD ["npm","start"]`; themes bundled) and `scoreboard/compose.yml` + `scoreboard/.env.example` (app + `postgres:17-alpine`, offline) per contracts/deploy.md
- [ ] T066 [US8] Add the scoreboard ECR repo `launchpad/<prefix>/scoreboard` to `infra/landing-zone/scoreboard.tf` (with `force_delete`) and output `scoreboard_repo_url`, plus the scoreboard's role ARNs as outputs if not already
- [ ] T067 [US8] Write `tools/launchpad-admin/src/commands/deploy-scoreboard.ts` per contracts/deploy.md: build and push `scoreboard/` (reusing `buildAndPush`), create or update Express service `<prefix>-scoreboard` (cpu 512, memory 1024, health `/healthz`, env incl. `THEME` and the `LAUNCHPAD_*` values, secrets `DATABASE_URL` and `SCOREBOARD_PASSCODE`, roles `scoreboard-execution` + `scoreboard-task`, apps network, event tag, fast rollout), wait for healthy, and print the URL with a reminder to set `event.json → scoreboardUrl` and run `publish-template`
- [ ] T068 [P] [US8] Unit-test `deploy-scoreboard` argument building in `tools/launchpad-admin/tests/deploy-scoreboard.test.ts` (roles, secrets, env, sizes) with mocked `aws`

---

## Phase 11: User Story 9: Attendee phone view (Priority: P3)

**Goal**: Attendees scan a QR code to see standings, a team's done and not-done milestones, app status, and public logs.

**Independent Test**: Quickstart Scenario 7.

- [ ] T069 [P] [US9] Write the pure redaction `scoreboard/src/server/domain/redact.ts` (`postgres(ql)?://user:pass@` → `postgres://***@`; `sk-…`, `ghp_…`, `github_pat_…`, `AKIA[0-9A-Z]{16}`, `xox[bp]-…` → `***`) and unit tests `scoreboard/tests/unit/redact.test.ts`
- [ ] T070 [US9] Add `GET /api/teams/:slug` (members' display names, done and not-done milestones with open-1st/2nd markers, app URL) and `GET /api/teams/:slug/logs?lines=200` (≤ 500; `FilterLogEvents` on `/launchpad/<prefix>/<slug>`; redacted; `404` before first deploy; `503` "unavailable" without AWS) in `scoreboard/src/server/routes/public.ts`
- [ ] T071 [US9] Build the attendee pages `scoreboard/src/app/page.tsx` (standings, polling every 5 s) and `scoreboard/src/app/teams/[slug]/page.tsx` (done / to-do, app link + status, logs with refresh and the note "Logs are public: never print secrets or personal data"); no celebrations, sound, or unrevealed winners (FR-020a/b/c)
- [ ] T072 [US9] Show a QR code to the attendee view on `/screen` (`qrcode`, corner of the leaderboard)

---

## Phase 12: User Story 10: Launchpad panel for hosts (Priority: P3)

**Goal**: Hosts see every team app and can restart, take offline / bring back, or reset a database from a phone.

**Independent Test**: Quickstart Scenario 8 (on AWS, with a deployed demo team).

- [ ] T073 [US10] Write `scoreboard/src/server/services/launchpad.ts` with the AWS SDK clients, using the task role, per research R9: list team apps (`<prefix>-*` services except the scoreboard, with URL, running/healthy, **last deploy time from the ECS service's newest deployment `createdAt`** (the scoreboard has no GitHub access), `held`, and **database size from `pg_database_size(<team db>)` over the scoreboard's own connection**, which works because db-admin grants the scoreboard login `pg_read_all_stats`, spec 002 T037 follow-up); `restart` (UpdateService force); `takeOffline` (SSM `held=true`, then UpdateExpressGatewayService with the paused image, keeping env and secrets); `bringBack` (image from SSM `last-image`, then `held=false`); `resetDatabase` (RunTask db-admin `reset <slug>`, wait, then restart); `{available: false}` when there are no credentials or `LAUNCHPAD_*` settings (FR-032); every action writes a `panel_action` row
- [ ] T074 [US10] Add the panel routes in `scoreboard/src/server/routes/admin/launchpad.ts` per contracts/http-api.md (`reset-database` requires `{confirm: "<slug>"}`); actions return 202 and run in the background with status visible on the next poll
- [ ] T075 [P] [US10] Unit-test `scoreboard/tests/unit/launchpad.test.ts` with mocked AWS clients: take-offline then bring-back restores the last image; reset runs db-admin then restarts; no credentials → unavailable
- [ ] T076 [US10] Build the host Launchpad screen `scoreboard/src/app/host/launchpad/page.tsx`, polling every 15 s with a Refresh button (FR-030): a card per team (address link, health, last deploy, held badge, database size), buttons Restart / Take offline or Bring back / Reset database (type the slug), and a logs drawer; shows "Launchpad status unavailable here" when unavailable

---

## Phase 13: Polish & Cross-Cutting Concerns

- [ ] T077 [P] Write `scoreboard/README.md` (run locally, run on the laptop with compose, deploy to AWS, theme packs, the passcode) and link it from the root `README.md`
- [ ] T078 [P] Accessibility pass: WCAG AA contrast for both themes, 44×44 px targets on host screens, keyboard focus states; add an axe check to the phone e2e project
- [ ] T079 Resume the Launchpad (start the database, set `/launchpad/<prefix>/closed` to false), run `setup` (rebuilds db-admin with the stats grant), `npm run admin -- db create scoreboard` (applies the grant to the existing login), run `deploy-scoreboard`, set `event.json → scoreboardUrl`, run `publish-template`, and run quickstart Scenarios 1–9, **including Take offline and Bring back under the real `scoreboard-task` role** (only tested with admin credentials so far; add `iam:PassRole` on the Express infrastructure role if AWS asks for it); record results and timings in `specs/001-hackathon-scoreboard/checklists/quickstart-run-1.md`; fix failures as separate commits
- [ ] T080 Dec 10 rehearsal on the real projector and audio: run Scenarios 1–9, then Reset; log it in the same checklist file

---

## Dependencies & Execution Order

### Phase dependencies

- **Setup (1)** → **Foundational (2)** → **US2 (3)** → **US1 (4)** = MVP.
- **US3 (5)** can start after Foundational in parallel with US2/US1 (theme files are separate), but
  T038 touches shared UI, so do it after T027 and T033.
- **US4 (6)** needs US1 (award events). **US5 (7)** and **US6 (8)** need US1. **US7 (9)** needs US1
  (Most Points) and US2 (side prizes pick people).
- **US8 (10)** needs the schema complete (after US7) for a full export. Deploy tasks T065–T068 can
  start any time after the MVP.
- **US9 (11)** needs US1. **US10 (12)** needs T065–T067 deployed to test for real (mocks before
  that).
- **Polish (13)** last.

### Cross-feature (spec 002)

- `launchpad-admin invite` / `create-repos` call the US2 routes (T023): **verify against the real
  scoreboard** once T023 ships (they were built against a fake).
- The Launchpad must be **resumed** (database started, `closed=false`) before T079.

## Parallel Opportunities

- **Phase 1**: T003, T004, T005.
- **Phase 2**: T008, T011, T017, T019, T020 alongside the schema/server chain.
- **US1**: T028 + T029 (pure engine and its tests) while T030–T031 are written.
- **US3**: T036 + T037 (theme content) in parallel with any server work. **This is Caleb's lane.**
- **US4**: T042, T043 (client components) are separate files.

```text
# Example: two people in parallel after the MVP
Chase:  T047–T055 (bonus, challenges, close)  →  T062–T068 (data, deploy)  →  T073–T076 (panel)
Caleb:  T036–T040 (Christmas theme)  →  T041–T046 (celebrations)  →  T060 (reveal)
```

## Implementation Strategy

### MVP first (target Dec 2)

Phases 1–4: a live scoreboard where hosts register teams and award milestones, and the projector
updates within 2 s. **Stop and demo.**

### Then by Dec 4 (the plan's scoreboard milestone)

US3 (theme), US4 (celebrations), US5 and US6 (bonuses, challenges, close), US8 deploy tasks, so the
scoreboard is live on AWS and its URL is in the template.

### Then by Dec 9

US7 (ceremony), US9 (phone view and logs), US10 (Launchpad panel), polish. The rehearsal is Dec 10
(T080).
