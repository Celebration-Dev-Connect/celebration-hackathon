# Implementation Plan: GitHub Sign-in for Hosts and Team Logs

**Branch**: `003-member-log-access` | **Spec**: [spec.md](spec.md)

## Summary

Use one GitHub App for both sign-in flows. Active organization members can read team logs, and the two configured organization owners can sign in to the hosted controls. Keep a local passcode on the offline LAN backup and use a separate credential for Launchpad synchronization. Start implementation after both hosts agree on the Constitution II amendment.

## Technical Context

- **Runtime** — Use the existing Node 24, Express 5, and Next.js 16 app. Use server-side HTTPS calls for the GitHub App web flow and membership lookup.
- **Data** — Use purpose-specific signed cookies with a dedicated server-side signing key. Use no new tables, accounts, services, or dependencies. See [data model](data-model.md).
- **Scope** — Guard `GET /api/teams/:slug/logs` before the handler reads from cache or CloudWatch. Require a host session for interactive admin requests and restrict the Launchpad credential to its four synchronization operations.
- **Deployment** — Configure the event org, the two host account IDs, the GitHub App client ID, and the exact HTTPS callback URL. Use dedicated scoreboard secrets for the client secret, session signing, and Launchpad synchronization. Select hosted or offline LAN mode explicitly. Incomplete GitHub configuration disables hosted sign-in and attendee log access. See [owner setup](quickstart.md).
- **Verification** — Mock GitHub and Launchpad for route tests. On staging, verify sign-in as both designated owners, an ordinary member, and a nonmember. Verify that the old passcode and attendee sessions fail on interactive host routes, then rehearse LAN scoring without internet.

## Constitution Check

| Principle | Application |
| --- | --- |
| I. Community Over Code | Active members can debug together. Public event participation and scoring remain accessible to everyone. |
| II. Keep It Stupid Simple | One GitHub App and a read-only membership permission cover both sign-in flows. |
| III. Humans Verify, Software Celebrates | Hosts still verify milestones and award points through the existing workflow. |
| IV. Disposable By Design | Event-tagged runtime secrets follow event teardown. Participant accounts, profiles, and provider tokens need no storage. |
| V. Bring Your Own Stack and Your Own AI | Browser log access works independently of coding agents and team app stacks. The CLI points to the team page. |
| VI. Theme Is a Costume | Sign-in and errors use neutral labels and keep theme-specific content in the theme pack. |
| VII. Two Hosts Can Run It | The two hosts can use the same GitHub accounts they already use for the event. Offline scoring remains available on the LAN backup. |

## Complexity Tracking

| Addition | Rationale |
| --- | --- |
| Organization-owned GitHub App and short-lived sessions | GitHub supplies the membership and ownership check without maintaining accounts. A configured list of two GitHub IDs limits interactive host access. |
| Scoped Launchpad credential and explicit offline mode | Preserves repo provisioning and LAN scoring while hosted interactive actions require a GitHub host session. |

## Design and rollout

Review [research](research.md), the [HTTP and CLI contract](contracts/log-access.md), the [owner setup and verification checklist](quickstart.md), and [implementation tasks](tasks.md). The implementation PR should update the original scoreboard and Launchpad artifacts alongside the code. Verify both hosts can sign in on staging before retiring the hosted passcode.
