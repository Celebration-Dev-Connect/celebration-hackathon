# Contract: team `./launchpad` command

A POSIX `sh` script at the template root. On Windows it runs in Git Bash. It needs only `git`; `gh`
is needed for `deploy` and `status` from the terminal, and the GitHub website works without it.
Agents use exactly these commands, as `AGENTS.md` documents. Each has a manual equivalent in the
quickstart handout (FR-011b).

All output is plain text. Exit code `0` means success; anything else means failure, with a
one-line `✗ <what went wrong>` followed by `→ <what to do>`.

| Command | Does | Manual equivalent |
|---|---|---|
| `./launchpad init [node\|python\|byo]` | Asks (or takes) the starter, moves it to the repo root, removes `starters/`, writes `.launchpad/manifest.json`, commits `chore: set up <starter> starter`. Refuses if already set up (FR-002a). | Copy the folder by hand, following the handout |
| `./launchpad dev` | Runs the app locally on `http://localhost:8080`, using the built-in local database unless `DATABASE_URL` is set (FR-015a/b). | `npm run dev` / `uvicorn …` |
| `./launchpad test` | Runs the starter's tests (`npm test` / `pytest`). For `byo`, runs `.launchpad/test.sh` if present, else says "no tests defined". | Same |
| `./launchpad deploy [--no-wait]` | Checks for a clean, pushed `main` (warns if not), runs `gh workflow run deploy.yml --ref main`, then `gh run watch`. On success prints the URL; on failure prints the run's failure summary and log tail. | GitHub → Actions → **Deploy** → *Run workflow* |
| `./launchpad status` | Last 3 deploy runs (time, result, commit) and whether the URL responds. | GitHub Actions tab + open the URL |
| `./launchpad logs [--lines N]` | Prints the app's recent logs (default 200) from `<manifest.scoreboardUrl>/api/teams/<slug>/logs`. The slug is the repo name minus `<prefix>-`. | Scoreboard phone view → your team → Logs |

`.launchpad/manifest.json`: `prefix` and `scoreboardUrl` are **stamped in by `launchpad-admin
publish-template`** (the scoreboard URL is only known once the scoreboard is deployed, so republish the
template then, before creating team repos) (so they work on a laptop with no GitHub variables). `init` keeps them and adds
`starter` and `testCommand`. The workflow and `logs` read it:

```json
{ "prefix": "xmas26", "scoreboardUrl": "https://xm-<id>.ecs.ca-central-1.on.aws",
  "starter": "node", "testCommand": "npm test", "templateVersion": "1" }
```

Messages (exact wording may be polished, but the meaning is fixed):

- Already set up → `✗ This repo is already set up with the node starter. → Nothing to do.`
- Deploy blocked by uncommitted changes → `⚠ You have changes that aren't pushed. The deploy uses what's on GitHub. Push first? [y/N]`
- `gh` missing → `✗ The GitHub CLI isn't installed. → Use the Run workflow button on GitHub instead (see QUICKSTART.md), or install it from https://cli.github.com`
