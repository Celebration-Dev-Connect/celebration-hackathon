# Tasks: GitHub Sign-in for Hosts and Team Logs

## Phase 1 - Approval

- [x] T001 Both hosts review [Principle II](../../.specify/memory/constitution.md), the two-host sign-in rule, org-wide log access, and the browser workflow for `./launchpad logs` in [spec.md](spec.md).

## Phase 2 - Member access (US1)

**Independent test**: An active org member can read a known log entry. An anonymous user, a nonmember, and a user with a pending invite see public team details but no log text.

- [x] T002 [US1] Add optional GitHub App configuration and a dedicated signing key in `scoreboard/src/server/config.ts`, document config in `scoreboard/.env.example`, and make disabled or incomplete sign-in fail closed for attendee logs.
- [x] T003 [US1] Implement the GitHub web flow in `scoreboard/src/server/routes/githubAuth.ts` and mount it in `scoreboard/src/server/app.ts`. Validate the [Sign-in attempt](data-model.md) fields, verify active membership server-side, then issue and validate an [Attendee session](data-model.md). Discard provider tokens and return only to a validated team path.
- [x] T004 [US1] Protect `GET /api/teams/:slug/logs` in `scoreboard/src/server/routes/public.ts` before any cache or CloudWatch read. Preserve line limits, plain text, redaction, and authorized missing-log responses.
- [x] T005 [US1] Update `scoreboard/src/app/teams/[slug]/page.tsx` and theme copy for sign-in, blocked membership, expiry, and unavailable logs. Stop log polling when the session is rejected.
- [x] T006 [US1] Update `launchpad/template/launchpad`, `AGENTS.md`, and the participant quickstart to use the browser flow. Update themed and event copy that calls the team logs public.
- [x] T007 [US1] Add mocked GitHub and Launchpad integration coverage in `scoreboard/tests/integration/` for anonymous access, active private membership, pending and nonmember accounts, cancelled or mismatched callback state, expired sessions, unavailable GitHub, redaction, and public team details.

## Phase 3 - Host sign-in and offline scoring (US2)

**Independent test**: Only the two configured active org owners can start a hosted host session. The offline backup can award points using its local passcode with no internet.

- [x] T008 [US2] Add the [hosted host session and deployment settings](data-model.md) to the GitHub callback, `scoreboard/src/server/config.ts`, `routes/host.ts`, and `middleware/hostAuth.ts`. Update the sign-in UI under `scoreboard/src/app/host/`. Require a valid hosted session on interactive admin endpoints, and accept local passcode sign-in only in offline LAN mode.
- [x] T009 [US2] Add a dedicated Launchpad synchronization credential in `scoreboard/src/server/app.ts` and `tools/launchpad-admin/src/lib/scoreboard.ts`. Limit it to the four method-and-path pairs in the [contract](contracts/log-access.md). Keep interactive routes and session creation outside that scope.
- [x] T010 [US2] Cover designated owners, ordinary members, unlisted owners, expired host sessions, attendee sessions, legacy passcodes, offline LAN sign-in, and scoped CLI access in `scoreboard/tests/integration/`. Update `scoreboard/scripts/live-check.ts` and test setup for the new authorization policy.

## Phase 4 - Rollout and verification

- [x] T011 Set hosted mode, the host account IDs, and scoreboard-only credential injection in `tools/launchpad-admin/src/commands/deploy-scoreboard.ts` and `infra/landing-zone/`. Set offline mode on the LAN backup in `scoreboard/compose.yml`. Document secret setup and teardown, and test deploy configuration without contacting AWS.
- [x] T012 Align `specs/001-hackathon-scoreboard/`, `specs/002-aws-launchpad/`, and their contracts with the shipped access rules. Update `scoreboard/README.md` and the event materials.
- [x] T013 Run an isolated scoreboard and Postgres locally, rehearse offline scoring and projector updates, and run the browser suite against a separate test database.
- [ ] T014 Verify both hosts' real GitHub sign-ins and attendee log access against a staging scoreboard using the installed GitHub App. Record the results before Chase deploys the hosted authentication change.

## Dependencies

T001 precedes implementation. T002 and T003 establish the shared sign-in flow. T004–T007 complete the attendee and CLI workflow. T008 and T009 can proceed independently after the shared flow is defined. T010 verifies the host and automation boundary. T011 and T012 follow the final interfaces. T013 verifies the local app. T014 depends on that rehearsal and the staging deployment.
