# The Star Board (scoreboard)

Host admin on phones, a live projector leaderboard with celebrations, surprise challenges, and the
awards ceremony for the DevConnect hackathon. Spec: [`specs/001-hackathon-scoreboard`](../specs/001-hackathon-scoreboard/spec.md).

One process serves everything: Express 5 (the API) and Next.js 16 (the pages), with Postgres.
Screens poll; there are no websockets.

| Page | Who | What |
|---|---|---|
| `/screen` | the projector | standings, celebrations, countdown, challenge, open firsts, QR code, the ceremony |
| `/host` | hosts' phones | People · Teams · Score · Challenges · Ceremony · Data · Launchpad |
| `/` and `/teams/<slug>` | attendees' phones | public standings, milestones, app status, and team logs for signed-in org members |

## Sign-in

On AWS, Caleb and Chase use **Sign in with GitHub** at `/host`. Active DevConnect members can use
GitHub sign-in on team pages to view logs. The offline backup uses the local `SCOREBOARD_PASSCODE`.
The organizer CLI reads `LAUNCHPAD_SYNC_TOKEN` for team and people synchronization.

## Run it locally

```sh
docker run -d --name sb-pg -e POSTGRES_PASSWORD=pw -p 127.0.0.1:55432:5432 postgres:17-alpine
cp .env.example .env          # DATABASE_URL, SCOREBOARD_PASSCODE, THEME
npm install
npm run dev                   # http://localhost:8080 (migrates and seeds the catalog on start)
```

Run `npm test` for unit tests and `npm run test:integration` for API tests on PGlite. Set up
Playwright using the rehearsal instructions below.

## Isolated local rehearsal

From `scoreboard/`, bring up the same image and local Postgres on loopback using a separate
Compose project. The passcode below is for local test data only.

```sh
export SCOREBOARD_PASSCODE=devconnect-local-test
export SCOREBOARD_BIND_ADDRESS=127.0.0.1 SCOREBOARD_PORT=18080
docker compose -p devconnect-test -f compose.yml -f compose.test.yml up -d --build --wait
```

For a Colima profile named `devconnect-test` using the standalone Compose command, set
`DOCKER_CONTEXT=colima-devconnect-test` and use `docker-compose` for the commands in this section.

Open `http://127.0.0.1:18080/host` and `/screen` in separate tabs. Try creating a team, awarding a
milestone, watching the projector update, and exporting and importing test data. GitHub sign-in,
membership and role checks, and log denial are covered in the integration suite with GitHub and
CloudWatch responses simulated. The real GitHub callback still needs a staging rehearsal.

Playwright resets its database. Create a separate database and point the suite there so your
manual rehearsal data stays intact.

```sh
docker compose -p devconnect-test -f compose.yml -f compose.test.yml exec db \
  createdb -U postgres scoreboard_e2e
npm ci
npx playwright install chromium
npm run test:e2e
```

Set `E2E_DATABASE_URL` if you use a different disposable database or port.

## Backup laptop (no internet)

```sh
cp .env.example .env          # set SCOREBOARD_PASSCODE; THEME=christmas-2026
docker compose up --build     # app on :8080 plus a local Postgres
```

Open `http://<laptop IP>:8080/screen` on the projector and `/host` on phones (same Wi-Fi). Move
the event across with **Data → Download export** on AWS, then **Import** on the laptop.

## Deploy to AWS

Follow the [GitHub App and staging checklist](../specs/003-member-log-access/quickstart.md). In AWS
Secrets Manager, store the GitHub App client secret as plaintext under
`launchpad/<prefix>/scoreboard/github-client-secret` in the event region with the event tag.
The deployment command generates the session-signing key and sync token on first use and
reuses them on subsequent deploys.

From the repo root, with the event's AWS credentials and Docker running:

```sh
npm run admin -- setup --skip-images                     # apply the landing-zone changes
npm run admin -- deploy-scoreboard --theme christmas-2026
```

It builds and pushes the image, updates the Express service, waits for health, and prints the URL.
The callback uses `scoreboardUrl` in `tools/launchpad-admin/event.json`. After staging verification
and rollout, run `npm run admin -- publish-template` to update the team template.
Details: [`contracts/deploy.md`](../specs/001-hackathon-scoreboard/contracts/deploy.md).

The Launchpad panel works only on AWS (it uses the scoreboard's task role); elsewhere it says
"unavailable".

## Theme packs

Everything people see (names, wording, colors, sounds, award categories, challenge presets) comes
from `themes/<id>/`; the code only knows neutral ids. `THEME` picks one.

- `theme.json`: app name, palette, fonts, strings, category and milestone display names, bonus
  types, challenge presets, award categories (Most Points last). Validated at start-up.
- `catalog.json`: milestone ids, categories, and base points. Keep ids and points identical across
  themes (a test checks).
- `assets/`: background art and sounds, served at `/theme/assets/…` (credits in `CREDITS.md`).

To make a new theme, copy `themes/default`, change the words, and set `THEME=<id>`. No code changes.

### Projector audio pack

Unzip the event audio pack on the projector laptop. Open `/screen` with the matching theme and
choose the unzipped folder under **Audio pack folder**, then tap **Tap to start the show**. The
browser stores the pack for that scoreboard address, so keep using the same browser and address.

Once teams are registered, select each team in projector setup and choose its name clip. Use a
WAV, MP3, or M4A between 0.1 and 2.5 seconds. The projector matches the clip to the team and name.
Reload `/screen` to return to setup when adding a late team or updating a name.

Preset announcements, preset challenge launches, and first-place results use the event voice.
Custom announcements and custom challenges play effects. If a first-place team has no name clip,
the projector shows the team name and plays the available milestone or challenge line.
