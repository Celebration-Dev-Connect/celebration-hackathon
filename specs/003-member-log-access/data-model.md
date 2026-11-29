# Data Model: GitHub Member Access to Team Logs

The feature uses two transient cookies and the existing team and log records. It introduces no database schema changes.

| Entity | Fields and constraints |
| --- | --- |
| Sign-in attempt | Random state, PKCE verifier, validated team slug, and expiry at most 10 minutes after creation. Signed and scoped to sign-in routes. A callback consumes the cookie. A missing, expired, or mismatched attempt grants no session. |
| Attendee session | Signed access marker bound to the configured organization and a server-checked expiry 30 minutes after issuance. Issued after GitHub confirms active membership. Cookie is `HttpOnly`, `Secure` in deployment, and `SameSite=Lax`. The logs route validates the signature and expiry. |

Sign-in state and the attendee session use a dedicated strong signing key. The browser receives no GitHub token. The server discards user access and refresh tokens after the membership result and keeps no membership profile.
