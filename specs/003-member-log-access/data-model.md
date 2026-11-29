# Data Model: GitHub Sign-in for Hosts and Team Logs

The feature uses transient cookies, server configuration, and the existing team and log records. It introduces no database schema changes.

| Entity | Fields and constraints |
| --- | --- |
| Sign-in attempt | Random state, PKCE verifier, purpose (`host` or `logs`), validated team slug for logs, and expiry at most 10 minutes after creation. Signed and scoped to sign-in routes. A callback consumes the cookie. A missing, expired, or mismatched attempt grants no session. |
| Attendee session | Signed access marker bound to the configured organization and a server-checked expiry 30 minutes after issuance. Issued after GitHub confirms active membership. Cookie is `HttpOnly`, `Secure` in deployment, and `SameSite=Lax`. The logs route validates the signature and expiry. |
| Hosted host session | Separate signed cookie with host purpose, verified GitHub account ID, organization, and a server-checked 30-minute expiry. Issued after confirming active owner membership and a match against the two configured account IDs. Check the configured IDs on each hosted admin request. Use `HttpOnly`, `Secure`, and `SameSite=Lax`. |
| Deployment settings | Explicit hosted or offline LAN mode. Hosted mode has exactly two distinct GitHub account IDs and a dedicated high-entropy Launchpad credential. Offline mode has a local host passcode. Keep both credentials server-side. |

Sign-in state and GitHub sessions use a dedicated strong signing key with purpose checked on validation. The server discards user access and refresh tokens after the membership result and keeps no membership profile.
