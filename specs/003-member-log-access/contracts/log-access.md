# HTTP and CLI Contract: GitHub Member Access to Team Logs

| Interface | Expected behavior |
| --- | --- |
| `GET /api/auth/github/start?team=<slug>` | Validates the team slug, stores a short-lived sign-in attempt, and redirects to GitHub with state and PKCE. Uses the configured callback URL. |
| `GET /api/auth/github/callback` | Verifies and clears the sign-in attempt, exchanges the code, and checks active org membership. Redirects to the validated team page with a session or a safe sign-in status. |
| `GET /api/teams/:slug/logs?lines=200` | Requires a valid attendee session before accessing CloudWatch or cached logs. Returns redacted plain text up to the existing 500-line maximum. Responds with `401` for a missing or expired session and `503` when participant log access is disabled. Retains the existing authorized `404` and Launchpad-unavailable behavior. |
| `GET /api/admin/launchpad/:slug/logs` | Continues to require existing host authorization. |
| `./launchpad logs` | Prints the URL of the current repository's team page and tells the user to sign in there. A legacy `--lines` argument can be accepted with a message that the browser controls how many lines it displays. |

Redirects back to the scoreboard use only a verified local team path. Callback errors expose a safe status without provider response details. Authentication and log responses use `Cache-Control: no-store`. Both log routes retain credential-pattern redaction.
