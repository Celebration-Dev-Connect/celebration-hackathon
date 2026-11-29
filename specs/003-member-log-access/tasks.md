# Tasks: GitHub Member Access to Team Logs

## Phase 1 - Approval

- [ ] T001 Both hosts review [Principle II](../../.specify/memory/constitution.md), the org-wide log visibility decision in [spec.md](spec.md), and the browser workflow for `./launchpad logs`.

## Phase 2 - Member access (US1)

**Independent test**: An active org member can read a known log entry. An anonymous user, a nonmember, and a user with a pending invite see public team details but no log text.

- [ ] T002 [US1] Add optional GitHub App configuration and a dedicated signing key in `scoreboard/src/server/config.ts`, document config in `scoreboard/.env.example`, and make disabled or incomplete sign-in fail closed for attendee logs.
- [ ] T003 [US1] Implement the GitHub web flow in `scoreboard/src/server/routes/githubAuth.ts` and mount it in `scoreboard/src/server/app.ts`. Validate the [Sign-in attempt](data-model.md) fields, verify active membership server-side, then issue and validate an [Attendee session](data-model.md). Discard provider tokens and return only to a validated team path.
- [ ] T004 [US1] Protect `GET /api/teams/:slug/logs` in `scoreboard/src/server/routes/public.ts` before any cache or CloudWatch read. Preserve line limits, plain text, redaction, and authorized missing-log responses.
- [ ] T005 [US1] Update `scoreboard/src/app/teams/[slug]/page.tsx` and theme copy for sign-in, blocked membership, expiry, and unavailable logs. Stop log polling when the session is rejected.
- [ ] T006 [US1] Update `launchpad/template/launchpad`, `AGENTS.md`, and the participant quickstart to use the browser flow. Update themed and event copy that calls the team logs public.
- [ ] T007 [US1] Add mocked GitHub and Launchpad integration coverage in `scoreboard/tests/integration/` for anonymous access, active private membership, pending and nonmember accounts, cancelled or mismatched callback state, expired sessions, unavailable GitHub, redaction, and public team details.

## Phase 3 - Preserve host access (US2)

**Independent test**: With GitHub App sign-in disabled, a host can read team logs via the passcode-protected Launchpad panel when AWS is reachable.

- [ ] T008 [US2] Verify the existing admin logs route in `scoreboard/src/server/routes/admin/` rejects attendee-only sessions and accepts host authorization. Cover both cases in the scoreboard integration suite.

## Phase 4 - Rollout and verification

- [ ] T009 Add scoreboard-only credential injection in `tools/launchpad-admin/src/commands/deploy-scoreboard.ts` and `infra/landing-zone/`. Limit access to event-specific secrets, document setup and teardown, and test deploy configuration without contacting AWS.
- [ ] T010 Align `specs/001-hackathon-scoreboard/`, `specs/002-aws-launchpad/`, and their contracts with the shipped access rules. Update the public-log instructions in `scoreboard/README.md` and the event materials.
- [ ] T011 Register and install the private app following [quickstart.md](quickstart.md). Rehearse member sign-in and host access on staging, then record results before deploying the new log policy.

## Dependencies

T001 precedes implementation. T002–T004 establish the API boundary. T005 and T006 then update the attendee and CLI entry points and can proceed independently. T007 and T008 verify the authorization boundary. T009 and T010 can proceed independently after the interfaces stabilize. T011 depends on the preceding implementation and verification.
