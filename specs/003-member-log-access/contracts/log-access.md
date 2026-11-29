# HTTP and CLI Contract: GitHub Sign-in for Hosts and Team Logs

| Interface | Expected behavior |
| --- | --- |
| `GET /api/auth/github/start?team=<slug>` or `GET /api/auth/github/start?purpose=host` | Validates the requested purpose and team slug when applicable. Stores a short-lived sign-in attempt and redirects to GitHub with state and PKCE. Uses the same configured callback URL for both flows. |
| `GET /api/auth/github/callback` | Verifies and clears the sign-in attempt, exchanges the code, and checks active org membership. For host requests, also verifies owner status and the configured host ID. Redirects to the validated team page or `/host` with the corresponding session or a safe sign-in status. |
| `GET /api/teams/:slug/logs?lines=200` | Requires a valid attendee session before accessing CloudWatch or cached logs. Returns redacted plain text up to the existing 500-line maximum. Responds with `401` for a missing or expired session and `503` when participant log access is disabled. Retains the existing authorized `404` and Launchpad-unavailable behavior. |
| `POST /api/host/session` | Accepts the local passcode only in offline LAN mode. Hosted mode disables passcode sign-in. |
| `GET /api/host/session` and `DELETE /api/host/session` | Report a valid interactive host session for the deployment's mode and clear it on sign-out, respectively. |
| Interactive `/api/admin/*`, including `GET /api/admin/launchpad/:slug/logs` | Requires a valid host session for the deployment's mode. Rejects attendee cookies and the legacy `X-Host-Passcode` header. |
| Launchpad organizer CLI | Uses a separate machine credential for `GET /api/admin/people`, `GET /api/admin/teams`, `PATCH /api/admin/people/:id/github-status`, and `PATCH /api/admin/teams/:id/launchpad` only. This credential cannot create a session. |
| `./launchpad logs` | Prints the URL of the current repository's team page and tells the user to sign in there. A legacy `--lines` argument can be accepted with a message that the browser controls how many lines it displays. |

Redirects back to the scoreboard use fixed local paths or a verified local team path. Callback errors expose a safe status without provider response details. Authentication and log responses use `Cache-Control: no-store`. Both log routes retain credential-pattern redaction.
