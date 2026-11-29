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

---

# Run 2: Dec 10 rehearsal at the venue (T080)

Bring: the projector laptop, both host phones, the backup laptop (with `docker compose up --build`
already run once at home so the image is built), and a phone for the attendee view.

## Before (10 min)

- [ ] Resume AWS if paused (start the database, `/launchpad/xmas26/closed` = `false`); `curl <url>/healthz` → `ok`
- [ ] Get the passcode: `aws secretsmanager get-secret-value --secret-id launchpad/xmas26/scoreboard/passcode --query SecretString --output text`

## Automated pass (about 3 min)

- [ ] `cd scoreboard && SCOREBOARD_PASSCODE=… npx tsx scripts/live-check.ts <url>` → all PASS (leaves rehearsal data on the board for the checks below)

## By eye and ear (the part only people can check)

- [ ] Projector: open `/screen`, tap "Tap to start the show", full screen. Names and totals readable from the back row
- [ ] Sound through the venue audio: award a fresh milestone (1st → fanfare), a 2nd (banner chime), a 3rd (toast)
- [ ] Mute and Reduced motion from a host phone change the projector within a couple of seconds
- [ ] Skip ends a celebration early; Replay (↻ on a recent award) plays it again
- [ ] Post a 5-minute Stocking Stuffer: card and countdown on the projector; "time's up" at zero
- [ ] Set scoring to close in 3 minutes: countdown turns prominent; awards refused after close; Reopen works
- [ ] Ceremony: enter judged winners and a side prize, Draw the door prize, step through with Next. Build-up then reveal; Grand Champion last with the champion sound
- [ ] Door prize "Reveal now" outside the ceremony: names shuffle, then land
- [ ] QR code on the projector scans from the middle of the room; attendee pages load on venue Wi-Fi
- [ ] Host phones on venue Wi-Fi: People, Teams, Score each respond within a second or two
- [ ] Launchpad tab lists team apps (deploy the smoke test or a demo team first if none)

## Backup laptop drill (target < 5 min)

- [ ] Data → Download export on AWS
- [ ] Backup laptop on venue Wi-Fi: `docker compose up`; Data → Import the file; standings identical
- [ ] Point the projector at `http://<laptop IP>:8080/screen`; a host phone can award on the laptop

## After

- [ ] Data → Reset (type RESET) on AWS and on the laptop; the catalog is still there
- [ ] Note anything to fix below, then pause AWS if the event isn't the next day

Notes:
