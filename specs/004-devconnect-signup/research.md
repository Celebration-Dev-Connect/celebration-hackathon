# DevConnect hub research

## Public hosting

**Decision** Publish the static hub from the dedicated GitHub Pages project repository
`Celebration-Dev-Connect/join`. The repository is public and holds only static assets. A
branch-based release suits files that need no build. The scoreboard repository remains outside
the Pages hosting configuration.

**Rationale** The organization has admin access on GitHub. A separate project provides the
`/join/` URL without introducing an organization-level homepage or changing the scoreboard.
[GitHub Pages hosting and project URLs](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages)

## Private service

**Decision** Use a Worker and a private D1 database if DevConnect has Cloudflare access. Use
an identity-only OAuth App for newcomer sign-in and a separate private GitHub App for
organization invitations. The standalone service owns the callback routes, credentials, and
host controls.

**Rationale** The GitHub App exchange requires a client secret and invitation creation requires
organization Members write access. The installed scoreboard app has Members read. A dedicated
app lets its limits remain in place. Nonmembers can authorize public identity sign-in. GitHub
Pages cannot perform the privileged steps.
[GitHub OAuth authorization](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/authorizing-oauth-apps),
[GitHub App visibility](https://docs.github.com/en/apps/creating-github-apps/registering-a-github-app/making-a-github-app-public-or-private),
and [organization invitation API](https://docs.github.com/en/rest/orgs/members#create-an-organization-invitation).

## Event rollout

**Decision** Keep the December 12 event link in the card. Enable the inline RSVP after both
hosts agree to the temporary dietary collection and the authenticated scoreboard flow is
verified. Use the existing People roster so hosts can check attendees in there.

**Rationale** The [Church Center event](https://celebrationedmonton.churchcenter.com/groups/events/56902523)
is already published. Attendees can refer to it for event details. The optional GitHub
profile lookup fills the display field from public profile data and the attendee can edit it.
The scoreboard stores dietary text in a separate table and excludes it from exports.
[GitHub's public profile API](https://docs.github.com/en/rest/users/users#get-a-user)
