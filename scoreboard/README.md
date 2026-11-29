# The Star Board (scoreboard)

Host admin on phones, a live projector leaderboard with celebrations, surprise challenges, and the
awards ceremony for the DevConnect hackathon. Spec: [`specs/001-hackathon-scoreboard`](../specs/001-hackathon-scoreboard/spec.md).

One process serves everything: Express 5 (the API) and Next.js 16 (the pages), with Postgres.
Screens poll; there are no websockets.

| Page | Who | What |
|---|---|---|
| `/screen` | the projector | standings, celebrations, countdown, challenge, open firsts, QR code, the ceremony |
| `/host` | hosts' phones | People · Teams · Score · Challenges · Ceremony · Data · Launchpad |
| `/` and `/teams/<slug>` | attendees' phones | standings, a team's to-do list, app status, public logs |

## The passcode

Hosts sign in with one shared passcode (`SCOREBOARD_PASSCODE`). On AWS it lives in Secrets
Manager at `launchpad/<prefix>/scoreboard/passcode` (`setup` creates it):

```sh
aws secretsmanager get-secret-value --secret-id launchpad/xmas26/scoreboard/passcode \
  --query SecretString --output text
```

Tools can send it as the `X-Host-Passcode` header instead of signing in (`launchpad-admin` does).

## Run it locally

```sh
docker run -d --name sb-pg -e POSTGRES_PASSWORD=pw -p 55432:5432 postgres:17-alpine
cp .env.example .env          # DATABASE_URL, SCOREBOARD_PASSCODE, THEME
npm install
npm run dev                   # http://localhost:8080 (migrates and seeds the catalog on start)
```

Tests: `npm test` (unit), `npm run test:integration` (whole API on PGlite, no Docker), and
`npm run test:e2e` (Playwright; needs the Postgres above: `E2E_DATABASE_URL=… npm run test:e2e`).

## Backup laptop (no internet)

```sh
cp .env.example .env          # set SCOREBOARD_PASSCODE; THEME=christmas-2026
docker compose up --build     # app on :8080 plus a local Postgres
```

Open `http://<laptop IP>:8080/screen` on the projector and `/host` on phones (same Wi-Fi). Move
the event across with **Data → Download export** on AWS, then **Import** on the laptop.

## Deploy to AWS

From the repo root, with admin AWS credentials and Docker running:

```sh
npm run admin -- setup                                   # once: landing zone, database, passcode
npm run admin -- deploy-scoreboard --theme christmas-2026
```

It builds the image, pushes it, creates or updates the `<prefix>-scoreboard` Express service, waits
until healthy, and prints the URL. The first time, put that URL in
`tools/launchpad-admin/event.json → scoreboardUrl` and run `npm run admin -- publish-template`.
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
