# Quickstart: validating the scoreboard

Scenarios that prove the scoreboard works end to end. Run Scenarios 1–6 locally first, then 7–8 on
AWS. The Dec 10 rehearsal is Scenarios 1–9 on the real projector. API shapes are in
[contracts/http-api.md](contracts/http-api.md), and theme format in
[contracts/theme-pack.md](contracts/theme-pack.md).

## Prerequisites

Node 24 and Docker (for Postgres and the compose backup). For Scenarios 7–8: the Launchpad set up
and resumed (spec 002), and `npm run admin -- deploy-scoreboard` run once.

```bash
cd scoreboard && cp .env.example .env     # set SCOREBOARD_PASSCODE, THEME=christmas-2026
docker compose up -d db && npm install && npm run dev   # http://localhost:3000
npm test && npm run test:e2e
```

## 1. Register, check in, form teams (US2, SC-004)

On a phone-sized window at `/host`: sign in with the passcode, add 12 people (3 without GitHub),
check in 10, add 2 walk-ins, form 5 teams. **Expect**: under 5 minutes; teams appear on `/screen` at
0 points within 2 s; members without GitHub show a "no GitHub" flag but join fine.

## 2. Scoring maths (US1, SC-002, SC-003)

Award `first-live-url` (base 40) to teams A, B, C, then undo A's. **Expect**: A, B, C get 60, 50, 40;
after the undo B is 60 and C is 50; `/screen` reflects each change within 2 s; a duplicate award for
B is refused; with scoring closed, an award is refused. Hand-check all five totals against
`docs/challenges.md` after a mixed run of about 20 awards: zero discrepancies.

## 3. Celebrations (US4, SC-006)

With `/screen` open and the audio unlocked: award three milestones within 2 seconds. **Expect**:
full-screen → banner → toast play in order, never overlapping; Skip from the phone ends the current
one; Replay replays a past one; reloading `/screen` replays nothing; with reduced motion on there are
no particles, and with mute on there's no sound.

## 4. Challenges, countdown, bonuses (US5, US6)

Post a 2-minute challenge, award it to two teams (1st ×1.5, 2nd ×1.25), let the timer expire ("time's
up", late award still allowed), give +25 `helping-hand` (no multiplier) and −10 correction (no
celebration). Set scoring to close in 3 minutes. **Expect**: countdown correct and prominent under
10 min; awards refused after close until reopened; open-firsts panel drops a milestone after its 1st
and removes it after its 2nd.

## 5. Ceremony and side prizes (US7)

Enter 3 judged winners, one side prize by name, and a random door-prize draw (redraw once).
**Expect**: nothing shows on `/screen` or `/` until revealed; Next steps through the build-up and
reveal; Most Points is last and matches the leaderboard leader (tie-break noted if tied).

## 6. Theme swap (US3, SC-007)

Restart with `THEME=default`. **Expect**: no Christmas wording, art, or sound anywhere; same teams and
totals; delete one key from `theme.json` and the neutral name shows instead of an error.

## 7. Attendee phone view and logs (US9, FR-020c)

Scan the QR code on `/screen`. **Expect**: standings, a team's done/not-done list with open-1st
markers, app status and the last 200 log lines; a log line containing
`postgres://u:secret@host/db` shows as `postgres://***@host/db`; unrevealed winners never appear;
updates within 10 s.

## 8. Launchpad panel on AWS (US10, FR-030–032)

From `/host/launchpad` on a phone, with one demo team deployed: **Expect** address, running, last
deploy, health, database size. **Restart** → healthy again; **Take offline** → URL shows the paused page
within a minute and the team's own deploy is refused; **Bring back** → their app returns;
**Reset database** (type the slug) → empty guestbook, app healthy. On the backup laptop the panel
says "unavailable" and everything else works.

## 9. Backup laptop handover (FR-029, US8)

On AWS: Export. On the laptop: `docker compose up`, Import the file. **Expect**: identical teams,
awards, and totals; the projector can switch to the laptop in under 5 minutes. Then Reset (type
`RESET`) clears people/teams/awards but keeps the catalog and theme.
