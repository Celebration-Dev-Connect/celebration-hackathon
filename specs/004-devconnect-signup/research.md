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
host controls. Allow the Pages origin for its public RSVP submission.

**Rationale** The GitHub App exchange requires a client secret and invitation creation requires
organization Members write access. The installed scoreboard app has Members read. A dedicated
app lets its limits remain in place. Nonmembers can authorize public identity sign-in. GitHub
Pages cannot perform the privileged steps.
[GitHub OAuth authorization](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/authorizing-oauth-apps),
[GitHub App visibility](https://docs.github.com/en/apps/creating-github-apps/registering-a-github-app/making-a-github-app-public-or-private),
and [organization invitation API](https://docs.github.com/en/rest/orgs/members#create-an-organization-invitation).

## Event rollout

**Decision** Start with the already-public December 12 event link. Switch to the inline form when
private storage and host access have been verified and both hosts agree to the temporary dietary
collection. The host list is separate from GitHub invitation records.

**Rationale** The [Church Center event](https://celebrationedmonton.churchcenter.com/groups/events/56902523)
is already published. It covers the existing route while the private flow is configured. A sample
confirmation cannot be used as the production success state.

Removing live dietary notes leaves prior states recoverable for the configured D1 Time Travel
window. Include that window in the agreement before collecting notes.
[D1 Time Travel](https://developers.cloudflare.com/d1/reference/time-travel/)
