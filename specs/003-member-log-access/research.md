# Design Decisions: GitHub Member Access to Team Logs

## Organization authorization

Use an organization-owned GitHub App installed on the event organization with **Members: read** as its only organization permission. After exchanging the sign-in code server-side, use `GET /user/memberships/orgs/{org}` with the user access token and accept only `state: active`. This supports private membership and distinguishes a pending invitation from a confirmed member. A public membership list only sees members who disclose their membership. An OAuth App with `read:org` uses a broader scope. [GitHub App web flow](https://docs.github.com/en/apps/creating-github-apps/authenticating-with-a-github-app/generating-a-user-access-token-for-a-github-app) · [Membership endpoint](https://docs.github.com/en/rest/orgs/members#get-an-organization-membership-for-the-authenticated-user)

## Access lifetime

Verify membership at sign-in, issue a scoreboard-only session for 30 minutes, and discard the GitHub tokens after the check. This avoids storing provider credentials for each attendee and avoids calling GitHub for every refresh. A member removed just after sign-in can retain access until the current session expires. Rotate the attendee signing key if sessions must be revoked immediately.

## Terminal users

Have `./launchpad logs` print the team's browser link. Members can use the same GitHub sign-in flow there. Keeping automated text access would introduce a separate credential flow. The host API remains available through the existing host authorization.
