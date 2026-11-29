# Design Decisions: GitHub Sign-in for Hosts and Team Logs

## Organization authorization

Use an organization-owned GitHub App installed on the event organization with **Members: read** as its only organization permission. After exchanging the sign-in code server-side, use `GET /user/memberships/orgs/{org}` with the user access token and accept only `state: active`. This supports private membership and distinguishes a pending invitation from a confirmed member. A public membership list only sees members who disclose their membership. An OAuth App with `read:org` uses a broader scope. [GitHub App web flow](https://docs.github.com/en/apps/creating-github-apps/authenticating-with-a-github-app/generating-a-user-access-token-for-a-github-app) · [Membership endpoint](https://docs.github.com/en/rest/orgs/members#get-an-organization-membership-for-the-authenticated-user)

For host sign-in, also require the membership response's `role: admin` (GitHub's value for organization ownership) and a match between its `user.id` and one of the two configured host IDs. Numeric IDs keep access tied to the same accounts if GitHub handles change. Checking the two IDs avoids granting scoreboard controls automatically to future org owners. [GitHub membership roles](https://docs.github.com/en/rest/orgs/members#set-organization-membership-for-a-user)

## Access lifetime

Verify eligibility at sign-in, issue a scoreboard-only session for 30 minutes, and discard the GitHub tokens after the check. GitHub eligibility changes take effect at the next sign-in. Hosted admin requests also check the host ID against current configuration, so removing a host ID from the deployed configuration ends that host's access. Rotating the signing key invalidates all GitHub scoreboard sessions.

## Terminal users

Have `./launchpad logs` print the team's browser link. Members can sign in there. Give the organizer CLI its own credential for the four people and team synchronization operations. This keeps unattended provisioning working and limits what a CLI credential can do.

## Offline operation

Keep passcode sign-in only in the explicitly configured LAN backup. A GitHub outage on the hosted instance should require switching to the backup for new host sign-ins. Automatic passcode fallback on the hosted instance would expose a second sign-in path.
