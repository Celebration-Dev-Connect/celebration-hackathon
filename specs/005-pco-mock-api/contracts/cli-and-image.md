# Contract: commands and container image

Repo: `Celebration-Dev-Connect/pco-practice-api` (public). Same commands from `npx` and from the
image.

## Commands

| Command | Does | Exit |
|---|---|---|
| `pco [--data <dir>] [--port 4010] [--host 127.0.0.1]` | Validate the data files, then serve. `--data` defaults to `./pco-data` if it exists, else the built-in invented church. Prints `Practice Planning Center on http://<host>:<port> (N records, data from <dir>)`. | 0 on Ctrl+C; 1 with `<file> record <id>: <problem>` if data is invalid |
| `pco check [--data <dir>]` | Validate only (for CI and agents). Prints `✓ pco-data is valid (N records)` or every problem found. | 0 / 1 |
| `pco init [node\|python\|byo]` | In the current repo: copy the built-in `pco-data/` (if absent) and `PCO.md`; then per starter (auto-detected from `.launchpad/manifest.json`, else the argument): add the client example and its test, add `PCO_*` defaults, patch the Dockerfile (see below). Prints what it changed and the next command. Idempotent: re-running changes nothing already done. | 0 / 1 |
| `with-pco <command…>` | Image only. Start `pco` on `127.0.0.1:4010` with `/pco/data`, wait for `/_practice/health` (≤ 10 s), then `exec` the command. If the stand-in exits, the container exits (so the deploy health check catches broken data). | the command's |

Local entry points:

```sh
npx -y github:Celebration-Dev-Connect/pco-practice-api            # serve (pco)
npx -y github:Celebration-Dev-Connect/pco-practice-api init       # bring it into this repo
docker run --rm -p 4010:4010 -v "$PWD/pco-data:/pco/data" \
  ghcr.io/celebration-dev-connect/pco-practice-api --host 0.0.0.0  # serve, no Node needed
docker run --rm -v "$PWD:/work" -w /work ghcr.io/celebration-dev-connect/pco-practice-api init
```

## Image `ghcr.io/celebration-dev-connect/pco-practice-api`

- Tags: `1`, `1.x.y`, `latest`; platforms linux/amd64 and linux/arm64. Published by the repo's
  release workflow; public package.
- Layout:

  ```
  /pco/node            Node 24 binary (glibc)
  /pco/app/            engine (.mjs), catalog.json, openapi/, PCO.md
  /pco/data/           built-in invented church (replaced by the team's COPY)
  /pco/pco             shell wrapper: /pco/node /pco/app/src/cli.mjs "$@"
  /pco/with-pco        shell wrapper described above
  ```

- Entrypoint `/pco/pco`; default args `--host 0.0.0.0` only when run directly as its own
  container.

## Dockerfile patch made by `init` (Node and Python starters)

```dockerfile
# Practice Planning Center (https://github.com/Celebration-Dev-Connect/pco-practice-api)
COPY --from=ghcr.io/celebration-dev-connect/pco-practice-api:1 /pco /pco
COPY pco-data /pco/data
…
CMD ["/pco/with-pco", "<the starter's original command>"]
```

The app still serves `$PORT`; the stand-in listens only on `127.0.0.1:4010` inside the
container. Alpine-based BYO images: `RUN apk add --no-cache nodejs` and use
`node /pco/app/src/cli.mjs` instead of `/pco/node` (the guide shows the lines).

## Settings a team's app reads

| Name | Practice default | Real PCO |
|---|---|---|
| `PCO_BASE_URL` | `http://127.0.0.1:4010` | `https://api.planningcenteronline.com` |
| `PCO_APP_ID` | `pco_practice_app` | your Personal Access Token client id |
| `PCO_SECRET` | `pco_practice_secret` | your PAT secret (as an `APP_` repo secret on the Launchpad) |

## Repo layout

```
pco-practice-api/
  README.md  PCO.md  AGENTS.md  LICENSE
  package.json            # "bin": { "pco": "src/cli.mjs" }; no dependencies
  src/                    # cli.mjs, server.mjs, catalog.mjs, store.mjs, query.mjs, validate.mjs, errors.mjs (// @ts-check)
  catalog.json            # compiled (npm run catalog)
  openapi/                # the eight pinned OpenAPI documents, unchanged
  pco-data/               # the invented church (npm run generate, then committed)
  scripts/                # build-catalog.mjs, generate-data.mjs (+ church.json), with-pco
  examples/node/  examples/python/  examples/byo.md
  tests/                  # unit + conformance (30 operations vs OpenAPI schemas)
  Dockerfile  .github/workflows/{ci.yml,release.yml}
```
