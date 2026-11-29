# Quickstart run 1: AWS (T079), 2026-11-29

Scoreboard `xmas26-scoreboard` on the Launchpad cluster (ca-central-1), theme `christmas-2026`,
deployed with `npm run admin -- deploy-scoreboard`. Checks run with
`scoreboard/scripts/live-check.ts` (API-level; visuals checked separately by browser tests).

## Setup

- [X] Launchpad resumed: database started, `/launchpad/xmas26/closed` = `false`
- [X] `setup --yes`: added the scoreboard ECR repo; rebuilt db-admin (with the `pg_read_all_stats`
  grant) and the paused image; scoreboard database and passcode already present
- [X] `deploy-scoreboard`: first create ~6 min; redeploys ~4 min (fast canary rollout)
- [X] `event.json → scoreboardUrl` set; `publish-template` run
- [X] Demo team app `xmas26-demo` (Node starter) deployed the way the team Deploy workflow does

## Results (clean board, run 2)

| Scenario | Result | Notes |
|---|---|---|
| 1. Register, check in, form teams | PASS | 12 people + 2 walk-ins + 5 teams in 2.3 s via API; on public state in 79 ms |
| 2. Scoring maths | PASS | 60/50/40, undo → 60/50, duplicate 409, closed 423; award visible in 76 ms |
| 3. Celebrations | PASS (feed) | full → banner → toast; skip/replay accepted. Queue/no-overlap/no-replay/skip on screen: Playwright `celebrations.spec.ts` |
| 4. Challenges, countdown, bonuses | PASS | 38/31, +25 no multiplier, −10 no celebration, close time published, open firsts update |
| 5. Ceremony and side prizes | PASS | hidden until revealed; draw + redraw; Most Points last = leader. Screen: `ceremony.spec.ts` |
| 6. Theme swap | PASS (tests) | `themes.test.ts` (identical totals), `no-theme-words.test.ts` |
| 7. Attendee view and logs | PASS | team page with open markers; redaction unit-tested; phone e2e + axe |
| 8. Launchpad panel (run 1, real `scoreboard-task` role) | PASS | lists app, db size 8.1 MB (stats grant works); restart 168 s; take offline → paused page 73 s; bring back 104 s; reset database 221 s. No extra `iam:PassRole` needed |
| 9. Backup laptop handover | PASS | AWS export → `docker compose up` on a laptop → import: identical standings; import < 1 s. Reset keeps the catalog |

Run 1 had 8 failures, all from a bug in the check script (overlapping team members, so the API
correctly refused two teams); fixed and rerun clean.

## Still to do by a person (T080, Dec 10 rehearsal)

- Projector at the venue: readability from the back row, sound through the venue audio, tap-to-start
- Host phones on venue Wi-Fi; QR code scans from the room
- Full ceremony with the real awards list; then Data → Reset
