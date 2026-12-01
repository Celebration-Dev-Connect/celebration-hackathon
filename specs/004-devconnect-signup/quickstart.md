# Validate and release the DevConnect hub

## Standalone GitHub invitations

Deploy the service on the Debian VM behind Caddy at `https://automationsolutions.ddns.net/hackathon/`.
Follow the [Debian deployment steps](../../devconnect-hub/service/README.md#debian-vm-deployment)
and register the OAuth callback at `https://automationsolutions.ddns.net/hackathon/auth/callback`.

Verify OAuth for both hosts and one consenting GitHub nonmember at the service URL before
publishing the link. The nonmember can request an invite and gets denied at `/host`. A designated
host can approve the request. Confirm retries produce one standard GitHub invitation, then have
the tester accept it. Verify that the join and host pages work independently of the scoreboard.

## Event RSVP

Both hosts approved inline RSVPs and temporary dietary notes. The
[Event RSVP Data amendment](../../.specify/memory/constitution.md#event-rsvp-data) records the
access and retention rules.

1. Chase deploys the scoreboard from the repo root with the DevConnect AWS credentials. Online
   RSVPs close at the event start on December 12, 2026 at 10:00 a.m. Edmonton time. Alberta Time
   is UTC−6, so the deployment uses `16:00:00Z`. [Alberta Time](https://www.alberta.ca/albertas-new-time-system-abt)

   ```sh
   npm run admin -- deploy-scoreboard --theme christmas-2026 \
     --rsvp-origin https://celebration-dev-connect.github.io \
     --rsvp-closes-at 2026-12-12T16:00:00Z
   ```

2. Before turning on the public form, confirm `OPTIONS /api/rsvp` with the Pages origin returns
   `204` and `Access-Control-Allow-Origin: https://celebration-dev-connect.github.io`. Confirm a
   different origin receives `403`. Rehearse the form against the deployed endpoint with
   synthetic names and a synthetic note. Verify manual entry, edited GitHub name autofill,
   a blank note, and a failed submission that reports the failure.
3. In **Host → People**, verify the test entries await check-in. Confirm that signed-out visitors
   cannot fetch the notes, and that the routine download omits them. Remove the synthetic test
   people before publishing the form. After the event's meal planning and follow-up, use
   **People → Clear dietary notes** and check the notes are gone. The AWS database configuration
   retains zero automated backups and skips the final snapshot.

## Publish

Each link can go live after its own rehearsal. Set `inviteUrl` to the invitation service URL or
`rsvpUrl` to the scoreboard's HTTPS `/api/rsvp` URL in `devconnect-hub/site/config.js`. Publish
only `devconnect-hub/site/` to the `Celebration-Dev-Connect/join` repository. Verify the Pages build
and published hub at phone and desktop widths. Check that Church Center event details remain
accessible from the hackathon card.

## Verification recorded November 30, 2026

- The public hub and hosted scoreboard health check returned `200`. The published `config.js`
  had both backend URLs empty. The deployed RSVP preflight returned `404`.
- Wrangler bundled the Worker with its D1 binding in dry-run mode. Both Worker tests passed
  using simulated GitHub responses and SQLite.
- Both scoreboard RSVP integration tests passed. The Chromium rehearsal used the actual form
  and RSVP API on separate local HTTPS origins. Manual RSVP, editable GitHub autofill, a blank
  note, failed submission and retry, host-only note access, export filtering, and note clearing
  passed with synthetic data. The GitHub profile response was simulated.
- In the hosted invitation rehearsal, a nonmember signed in and requested an invite, an org owner
  approved it, and GitHub showed one pending invitation. After the tester accepted, GitHub reported
  active membership. The hub now links to the verified invitation service.
