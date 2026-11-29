# DevConnect signup service

The Worker runs independently of the scoreboard. Static GitHub Pages files stay in
`../site/`. Live organizer and applicant cookies are scoped to the Worker origin.

## Verification

Run `node --test devconnect-hub/service/worker.test.mjs` from the repository root with Node 24
or later. The tests use the migration with SQLite and mock GitHub requests.

## Deployment

1. In the DevConnect Cloudflare account, create a D1 database and choose the permanent Worker
   origin. Copy `wrangler.example.toml` to the ignored `wrangler.toml` and set the real database ID,
   origins, host IDs, and RSVP closing time. Keep both feature flags disabled initially.
2. From this directory apply the migration with `npx wrangler@4 d1 migrations apply
devconnect-onboarding --remote` and deploy with `npx wrangler@4 deploy`.
3. Register an org-owned identity-only OAuth App with callback
   `https://<worker-host>/auth/callback`. Register and install a separate private GitHub App
   for the DevConnect organization with **Members: write** and no repository access.
4. Store `OAUTH_CLIENT_ID`, `OAUTH_CLIENT_SECRET`, `INVITE_APP_ID`,
   `INVITE_INSTALLATION_ID`, `INVITE_APP_PRIVATE_KEY`, and `SESSION_SECRET` as Worker
   secrets. Use a random session secret with at least 32 characters. The invitation key uses
   PKCS#8 PEM. Convert the GitHub download with `openssl pkcs8 -topk8 -nocrypt` and pipe
   it directly to the Worker secret command.
5. Enable invitations and verify with a nonmember and both hosts before setting `inviteUrl`
   in `../site/config.js`. The target is the Worker's `/join` route. The protected queue is
   `/host`.
6. After both event hosts agree to the additional signup and temporary dietary data, enable
   RSVPs and verify the flow. Set `rsvpUrl` to the Worker's `/rsvp` route. Hosts see the list
   at `/host/rsvps` and clear dietary notes there after the event when follow-up is complete.
   D1 backups retain prior values through the configured Time Travel window.
7. Publish only the contents of `../site/` to the `join` repository.

The public link page uses the existing Church Center event and Discord organizer contact while
the corresponding URL is empty.
