# Implementation Plan: GitHub Member Access to Team Logs

**Branch**: `003-member-log-access` | **Spec**: [spec.md](spec.md)

## Summary

Add a GitHub App sign-in flow to the existing scoreboard. Authorize log reads through a separate, short-lived attendee session. Keep the public pages and the host passcode flow on their current routes. Start implementation after both hosts agree on the Constitution II amendment.

## Technical Context

- **Runtime** — Use the existing Node 24, Express 5, and Next.js 16 app. Use server-side HTTPS calls for the GitHub App web flow and membership lookup.
- **Data** — Use purpose-specific signed cookies with a dedicated server-side signing key. Use no new tables, accounts, services, or dependencies. See [data model](data-model.md).
- **Scope** — Guard `GET /api/teams/:slug/logs` before the handler reads from cache or CloudWatch. Keep the host Launchpad panel on its own existing API.
- **Deployment** — Configure the event org, GitHub App client ID, and exact HTTPS callback URL. Inject the client secret and a strong session-signing key into the scoreboard from event-tagged AWS Secrets Manager secrets using its execution role. Missing configuration closes attendee access to logs. See [owner setup](quickstart.md).
- **Verification** — Mock GitHub and Launchpad for automated route tests. Before rollout, verify active and private membership, pending invitation, nonmembership, and anonymous direct access against a staging scoreboard.

## Constitution Check

| Principle | Application |
| --- | --- |
| I. Community Over Code | Active members can debug together. Public event participation and scoring remain accessible to everyone. |
| II. Keep It Stupid Simple | This PR proposes a log-only sign-in exception. The implementation uses the existing app and a read-only permission. |
| III. Humans Verify, Software Celebrates | Hosts still verify milestones and award points through the existing workflow. |
| IV. Disposable By Design | Event-tagged runtime secrets follow event teardown. Participant accounts, profiles, and provider tokens need no storage. |
| V. Bring Your Own Stack and Your Own AI | Browser log access works independently of coding agents and team app stacks. The CLI points to the team page. |
| VI. Theme Is a Costume | Sign-in and errors use neutral labels and keep theme-specific content in the theme pack. |
| VII. Two Hosts Can Run It | The host panel remains usable when GitHub sign-in is unavailable. Public and scoring functions remain available on the offline backup. |

## Complexity Tracking

| Addition | Rationale |
| --- | --- |
| Organization-owned GitHub App and short-lived attendee session | Restricts logs to active members without distributing a shared passcode or maintaining participant accounts. Membership already exists in GitHub. |

## Design and rollout

Review [research](research.md), the [HTTP and CLI contract](contracts/log-access.md), the [owner setup and verification checklist](quickstart.md), and [implementation tasks](tasks.md). The implementation PR should update the original scoreboard and Launchpad artifacts and participant copy alongside the code. Rehearse on staging before replacing the existing attendee logs route in production.
