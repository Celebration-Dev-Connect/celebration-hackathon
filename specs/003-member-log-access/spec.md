# Feature Specification: GitHub Member Access to Team Logs

**Feature Branch**: `003-member-log-access`

**Status**: Proposed

**Input**: Require GitHub sign-in and active membership in the Celebration Dev Connect organization to view team app logs.

## User Scenarios and Testing

### User Story 1 - View logs as an organization member (P1)

As a participant debugging a deployed app, I can sign in with my existing GitHub account and view recent logs for any event team, so teams can help each other without needing host access.

**Independent test**: Open the same team page as an active member, a user with a pending invite, and a nonmember on separate browser sessions.

1. **Given** an active member opens a team's logs, **when** they complete GitHub sign-in, **then** they can read and refresh the redacted logs from that team page.
2. **Given** an anonymous visitor opens a team's page or calls the logs API directly, **then** the page can show standings, milestones, app link, and status, while the API returns an authentication response without log text.
3. **Given** a signed-in user has a pending invite or no membership, **then** the scoreboard denies log access and explains that active membership is required.
4. **Given** a participant runs `./launchpad logs`, **then** the command provides the team page where they can sign in and read their logs.

### User Story 2 - Keep the host workflow available (P1)

As a host, I can use the existing passcode-protected Launchpad panel to debug team apps even if participant sign-in is unavailable.

**Independent test**: With GitHub sign-in disabled, sign in as a host and open a known team's logs from the Launchpad panel. In a separate browser, verify the same team's logs are unavailable through the attendee API.

### Edge Cases

- Expired sessions require a fresh membership check. If GitHub cannot verify membership or sign-in is unconfigured, attendee log access fails closed.
- A denied or cancelled sign-in returns the visitor to the team page with a readable status.
- Missing logs and Launchpad outages retain their existing meanings for authorized readers.
- On the offline laptop, standings and host scoring are available. App logs depend on Launchpad connectivity.

## Requirements

- **FR-001**: The attendee logs API MUST require a valid, unexpired attendee session. The server MUST confirm active membership in the configured GitHub organization before issuing a session.
- **FR-002**: The team page MUST guide attendees through GitHub sign-in and return them to their team page. Standings, milestones, app links, and app status MUST remain readable without signing in.
- **FR-003**: Attendee log access MUST be read-only and limited to team logs. Keep existing line limits and secret-pattern redaction. Log responses MUST use `Cache-Control: no-store`.
- **FR-004**: Host log access MUST continue through the existing host API and authentication. An attendee session MUST grant no host access.
- **FR-005**: Browser-based log access MUST be documented in the participant quickstart and agent instructions. `./launchpad logs` MUST provide the team-page URL without sending the person's GitHub CLI token to the scoreboard.
- **FR-006**: The scoreboard MUST keep provider credentials server-side. The app MUST require no participant accounts, profiles, or database records for sign-in.

## Success Criteria

- **SC-001**: Active members can sign in once and switch between team logs during their session.
- **SC-002**: Anonymous, expired, pending, and nonmember sessions cannot read logs through the attendee API. A GitHub outage or missing configuration cannot open anonymous access.
- **SC-003**: Hosts can open logs with their passcode, and public standings and scoring work with participant sign-in unavailable.

## Changes to existing specs

On implementation, this proposal replaces the public-log behavior in [scoreboard FR-020c and US9](../001-hackathon-scoreboard/spec.md) and [Launchpad FR-008, FR-008c, and the participant logs clarification](../002-aws-launchpad/spec.md). Update those specs and their linked contracts together with the code so the docs match the shipped behavior.
