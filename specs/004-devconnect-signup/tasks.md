# Tasks for the DevConnect hub

## Public landing page

Independent test: the GitHub Pages URL shows the four working destinations and approved
Keynote styling when the scoreboard is off.

- [x] T001 [US3] Adapt the preview into deployable static HTML, CSS, and accessible controls in `devconnect-hub/site/` (FR-010).
- [x] T002 [US3] Verify the public build and publish only the static files to `Celebration-Dev-Connect/join` through GitHub Pages (SC-006).

## Standalone GitHub invitations

Independent test: a GitHub nonmember can authenticate, request an invitation, and accept it
after a designated host approves.

Caleb confirmed both hosts' approval of GitHub sign-in and storage of the verified username and
numeric account ID on November 30, 2026.

- [x] T003 [US1] Configure the standalone service and schema in `devconnect-hub/service/` for [Invitation.githubId, Invitation.login, Invitation.status, and Invitation.updatedAt](data-model.md).
- [x] T004 [US1] Implement identity verification, protected approvals, and idempotent invitation delivery in `devconnect-hub/service/` (FR-002, FR-005, FR-007 to FR-009).
- [x] T005 [US1] Provision the permanent endpoint and organization credentials, rehearse with a nonmember, and enable the site invitation link (SC-001, SC-004, SC-005).

## Private hackathon RSVP

Independent test: the checkbox opens the RSVP form, a guest registers without GitHub, and a
designated host sees the result privately.

- [x] T006 [US2] Implement the RSVP contract and People view in `scoreboard/` for [RSVP.personId, RSVP.dietary, Person.displayName, and Person.createdAt](data-model.md).
- [x] T009 [US2] Include a separate Church Center event link inside the hackathon card and provide optional editable GitHub name autofill in `devconnect-hub/site/` (FR-011).
- [x] T007 [US2] Record both hosts' agreement to temporary dietary collection and the additional signup route. Document the amendment and backup retention before launch. Caleb confirmed both hosts' agreement on November 30, 2026. See [Event RSVP Data](../../.specify/memory/constitution.md#event-rsvp-data).
- [ ] T008 [US2] Verify optional dietary input, host-only access, no false success, and data removal. Enable the private RSVP endpoint in `devconnect-hub/site/` after T007 (SC-002, SC-003).

T001 precedes T002. T003 and T004 precede T005. T006 and T007 can progress independently, and both precede T008. The static hub can release before either backend.

## Release status

The static hub is live at [DevConnect on GitHub Pages](https://celebration-dev-connect.github.io/join/).
The GitHub invite button points to the [standalone invite service](https://automationsolutions.ddns.net/hackathon/).
Church Center handles hackathon registration.
