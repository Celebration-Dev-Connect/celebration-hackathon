# DevConnect signup service

The invitation service runs independently of the scoreboard. Static GitHub Pages files stay in
`../site/`.

## Verification

Run `node --test devconnect-hub/service/worker.test.mjs` from the repository root with Node 24
or later. The tests use the SQLite migration and mock GitHub requests. They also verify the HTTP
adapter, prefixed callback, scoped cookies, and database persistence across restarts.

## Debian VM deployment

The Node 24 image listens on port 8080 and stores requests in `/data/invitations.sqlite`. Publish
it to `127.0.0.1:18787` with a persistent Docker volume mounted at `/data`. Use these values
for the DevConnect deployment.

| Setting | Value |
| --- | --- |
| `PUBLIC_ORIGIN` | `https://automationsolutions.ddns.net` |
| `PUBLIC_BASE_PATH` | `/hackathon` |
| `PAGES_URL` | `https://celebration-dev-connect.github.io/join/` |
| `GITHUB_ORG` | `Celebration-Dev-Connect` |
| `HOST_IDS` | `103465992,24993215` |
| `INVITES_ENABLED` | `false` until the credentials and live rehearsal are ready |

Build from this directory with `docker build -t devconnect-invitations .`. For a paused rehearsal,
put the table's values in a local, private `.env` file and start the image.

```sh
docker run -d --name devconnect-invitations --restart unless-stopped \
  --publish 127.0.0.1:18787:8080 \
  --mount type=volume,source=devconnect-invitations,target=/data \
  --env-file .env devconnect-invitations
```

Add the following inside the existing `automationsolutions.ddns.net` Caddy site. The proxy
preserves the `/hackathon` prefix.

```caddyfile
redir /hackathon /hackathon/ 308
handle /hackathon/* {
  reverse_proxy 127.0.0.1:18787
}
```

Verify `/hackathon/healthz` returns `200` and `/hackathon/` shows the paused page. Set the GitHub
OAuth App callback to `https://automationsolutions.ddns.net/hackathon/auth/callback`. Put
`OAUTH_CLIENT_ID`, `OAUTH_CLIENT_SECRET`, `INVITE_APP_ID`, `INVITE_INSTALLATION_ID`, and a
random `SESSION_SECRET` of at least 32 characters in the private env file. Mount the invitation
app's PKCS#8 PEM read-only into the container and point `INVITE_APP_PRIVATE_KEY_FILE` to it.
Use the dedicated organization GitHub App with **Members: read and write** and no repository
permissions.

Recreate the container with those settings, the same volume, and invitations enabled for the
live rehearsal. Verify both hosts can sign in at `/hackathon/host`, then verify a consenting
nonmember can request and accept one invitation via `/hackathon/`.

For optional organizer alerts, create an incoming webhook for the admin-only Discord text channel.
Mount a private file containing only the webhook URL and set `INVITE_DISCORD_WEBHOOK_URL_FILE`
to its path in the container. The service posts a generic alert with the organizer dashboard link
when it records a new pending request. If delivery fails, the request remains available in the
dashboard.

## Cloudflare deployment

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
