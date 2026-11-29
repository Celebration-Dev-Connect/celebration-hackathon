# Instructions for AI coding agents (and humans)

This is a hackathon team repo on the **Launchpad**. Read this before changing anything.

- The app must be **one container**, built from the `Dockerfile` at the repo root, serving HTTP on
  the port in `$PORT` (8080). `/` must return 200; it's the health check.
- Use the `./launchpad` command for everything: `init`, `dev`, `test`, `deploy`, `status`, `logs`.
- Deploy only with `./launchpad deploy` (or the **Run workflow** button). **Never add a `push`
  trigger** to `.github/workflows/deploy.yml`.
- Don't remove or rename `launchpad`, `.launchpad/`, `AGENTS.md`, or the Deploy workflow.
- `./launchpad logs` gives you the team scoreboard page. Open it and sign in with a GitHub account
  that has accepted its DevConnect organization invitation. Keep secrets and personal data out of logs.

_The full guide is coming in a later version of the template._
