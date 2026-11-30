# DevConnect hub implementation plan

**Branch** `004-devconnect-signup`  
**Date** 2026-11-29  
**Feature** [Specification](spec.md)

## Summary

Publish the Keynote-styled community links in the public organization repository
`Celebration-Dev-Connect/join`. GitHub Pages serves only the hub's static files. A standalone
service handles GitHub return URLs and invitation approvals. The existing scoreboard stores
event registrations and displays them under **Host → People**. The hackathon card links to
Church Center event details independently from the online RSVP.

## Technical Context

- **Web** Native HTML, CSS, and JavaScript published from the public Pages repository. Keep site
  source and planning artifacts alongside the build in this feature branch.
- **Services** A small Cloudflare Worker with D1 handles year-round invitations. The hackathon
  scoreboard accepts RSVP submissions and displays them in its authenticated People page.
- **External dependencies** GitHub Pages, an org-owned GitHub App, and a DevConnect-managed
  Cloudflare deployment. GitHub Pages needs no write credentials.
- **Test scope** Browser coverage for the four destinations and conditional RSVP UI. Backend
  rehearsal covers OAuth, host-only access, retries, and event data handling.

## Constitution Check

| Principle | Application                                                                                                                                              |
| --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| I         | Community links and hackathon registration remain available to people without GitHub.                                                                    |
| II        | One public static site and one small service support year-round onboarding.                                                                              |
| III       | A designated host approves each invite.                                                                                                                  |
| IV        | Year-round hosting is independent of the event teardown. The [approved RSVP amendment](../../.specify/memory/constitution.md#event-rsvp-data) governs temporary dietary notes. |
| V         | The site works without development tooling or AI.                                                                                                        |
| VI        | The public hub follows community branding and the signup alone carries the event date.                                                                   |
| VII       | Either designated host can operate the private dashboard.                                                                                                |

## Project Structure

```text
devconnect-hub/
├── site/                  # static files for the org Pages repository
└── service/               # standalone Worker configuration, handlers and migration
scoreboard/               # RSVP intake, storage and attendance view
specs/004-devconnect-signup/
├── spec.md
├── plan.md
├── research.md
├── data-model.md
├── contracts/
└── quickstart.md
```

## Complexity Tracking

| Deviation                                        | Need                                                                                                                                                                        | Approval                                                                                                |
| ------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| GitHub Pages and standalone managed service      | The community hub and organization invites must survive disposal of the hackathon AWS stack. A static site cannot perform GitHub's secret exchange or keep records private. | User selected GitHub Pages. Provision the standalone service with authorized DevConnect access.         |
| Additional RSVP route and temporary dietary data | Collect the food information attendees choose to share for meal planning, in a host-only list.                                                                              | Caleb confirmed both hosts’ agreement on November 30, 2026. Live verification remains required. |
