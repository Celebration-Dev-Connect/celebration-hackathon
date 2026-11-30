# DevConnect signup service

The Worker runs independently of the scoreboard. Static GitHub Pages files stay in
`../site/`. Live organizer and applicant cookies are scoped to the Worker origin.

## Verification

Run `node --test devconnect-hub/service/worker.test.mjs` from the repository root with Node 24
or later. The tests use the migration with SQLite and mock GitHub requests.

## Deployment

1. Chase signs in to the DevConnect Cloudflare account with `npx wrangler@4 login` and creates
   the database with `npx wrangler@4 d1 create devconnect-onboarding`. If the database already
   exists, use its ID. Copy `wrangler.example.toml` to the ignored `wrangler.toml` and set the
   database ID and permanent HTTPS `PUBLIC_ORIGIN`. Keep `INVITES_ENABLED` set to `false`.
2. From this directory, run `npx wrangler@4 d1 migrations apply devconnect-onboarding --remote`
   and `npx wrangler@4 deploy`. Confirm that `<origin>/healthz` responds `200` and `/join`
   responds `503` while invitations are paused.
3. In [DevConnect's OAuth App settings](https://github.com/organizations/Celebration-Dev-Connect/settings/applications),
   create an identity-only OAuth App with callback `<origin>/auth/callback`. Use the hub URL as
   the homepage. In [DevConnect's GitHub App settings](https://github.com/organizations/Celebration-Dev-Connect/settings/apps),
   create and install a private GitHub App with **Organization permissions → Members → Read and write**.
   Choose **Only on this account**, leave webhooks off, and leave repository permissions at **No access**.
4. Store `OAUTH_CLIENT_ID`, `OAUTH_CLIENT_SECRET`, `INVITE_APP_ID`,
   `INVITE_INSTALLATION_ID`, `INVITE_APP_PRIVATE_KEY`, and `SESSION_SECRET` as Worker
   secrets. Use a random session secret with at least 32 characters. The invitation key uses
   PKCS#8 PEM. Convert the GitHub download with `openssl pkcs8 -topk8 -nocrypt` and pipe
   it directly to the Worker secret command.
5. Verify both hosts can sign in at `/host` while invitations are paused. Set `INVITES_ENABLED`
   to `true`, redeploy the Worker, and rehearse its direct `/join` URL with a consenting
   nonmember test account. Confirm a single invitation, acceptance in GitHub, and rejection of
   organizer access for the nonmember. Set `inviteUrl` in `../site/config.js` to `<origin>/join`
   once that rehearsal passes.
6. Publish only the contents of `../site/` to the `join` repository.

The invite card uses the Discord organizer contact until `inviteUrl` is configured.
The scoreboard handles the independent event RSVP.
