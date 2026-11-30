# Feature Specification: GitHub Sign-in for Hosts and Team Logs

**Feature Branch**: `003-member-log-access`

**Status**: Approved for implementation

**Input**: Require GitHub sign-in and active Celebration Dev Connect membership for team logs. Use the same app for hosted scoreboard sign-in by the two designated org owners, Caleb and Chase.

## User Scenarios and Testing

### User Story 1 - View logs as an organization member (P1)

As a participant debugging a deployed app, I can sign in with my existing GitHub account and view recent logs for any event team, so teams can help each other without needing host access.

**Independent test**: Open the same team page as an active member, a user with a pending invite, and a nonmember on separate browser sessions.

1. **Given** an active member opens a team's logs, **when** they complete GitHub sign-in, **then** they can read and refresh the redacted logs from that team page.
2. **Given** an anonymous visitor opens a team's page or calls the logs API directly, **then** the page can show standings, milestones, app link, and status, while the API returns an authentication response without log text.
3. **Given** a signed-in user has a pending invite or no membership, **then** the scoreboard denies log access and explains that active membership is required.
4. **Given** a participant runs `./launchpad logs`, **then** the command provides the team page where they can sign in and read their logs.

### User Story 2 - Sign in to host the event (P1)

As one of the two event hosts, I can sign in to the hosted scoreboard with my GitHub account and use the host controls, including the Launchpad panel. I can keep running the event from the LAN backup if GitHub or the internet is unavailable.

**Independent test**: On the hosted scoreboard, sign in with a designated org owner, an ordinary member, and an owner outside the host list. Only the designated owner can award a milestone or read host logs. Then disconnect the backup laptop from the internet and verify a host can sign in locally and award points.

1. **Given** Caleb or Chase signs in from `/host`, **when** GitHub returns active organization owner membership and the account matches the configured host list, **then** the scoreboard issues a host session.
2. **Given** an ordinary member or an owner outside the host list signs in, **then** hosted controls and interactive admin API calls stay locked.
3. **Given** the hosts switch to the offline LAN backup, **then** its configured local passcode allows scoring and ceremony controls without GitHub. App logs still depend on Launchpad connectivity.
4. **Given** Launchpad automation uses its own credential, **then** it can synchronize people and team data through its intended endpoints and gains no interactive host session.

### Edge Cases

- Expired sessions require a fresh membership check. If GitHub cannot verify membership or sign-in is unconfigured, attendee log access fails closed.
- A denied or cancelled sign-in returns the visitor to the team page with a readable status.
- Missing logs and Launchpad outages retain their existing meanings for authorized readers.
- Missing GitHub configuration or a GitHub outage closes new hosted host sign-ins. The hosted deployment never switches itself to passcode mode.

## Requirements

- **FR-001**: The attendee logs API MUST require a valid, unexpired attendee session. The server MUST confirm active membership in the configured GitHub organization before issuing a session.
- **FR-002**: The team page MUST guide attendees through GitHub sign-in and return them to their team page. Standings, milestones, app links, and app status MUST remain readable without signing in.
- **FR-003**: Attendee log access MUST be read-only and limited to team logs. Keep existing line limits and secret-pattern redaction. Log responses MUST use `Cache-Control: no-store`.
- **FR-004**: The hosted scoreboard MUST require GitHub sign-in for host controls and all interactive admin routes, including host logs. The server MUST confirm active membership, organization owner status, and a match against the two configured GitHub account IDs. An attendee session MUST grant no host access.
- **FR-005**: Browser-based log access MUST be documented in the participant quickstart and agent instructions. `./launchpad logs` MUST provide the team-page URL without sending the person's GitHub CLI token to the scoreboard.
- **FR-006**: The scoreboard MUST keep provider credentials server-side. The app MUST require no participant accounts, profiles, or database records for sign-in.
- **FR-007**: The offline LAN backup MUST support a local host passcode in an explicitly selected offline deployment mode. The hosted deployment MUST reject passcode sign-in and the legacy host-passcode header.
- **FR-008**: Launchpad automation MUST use a dedicated credential limited to people and team synchronization. It MUST NOT grant a browser session or access to scoring, logs, resets, or other interactive controls.

## Success Criteria

- **SC-001**: Active members can sign in once and switch between team logs during their session.
- **SC-002**: Anonymous, expired, pending, and nonmember sessions cannot read logs through the attendee API. A GitHub outage or missing configuration cannot open anonymous access.
- **SC-003**: Only Caleb and Chase can open hosted controls after GitHub sign-in, while they remain active org owners. The offline rehearsal can complete scoring with no internet connection.
- **SC-004**: Launchpad automation can still synchronize people and teams, and public standings remain accessible without GitHub sign-in.

## Changes to existing specs

On implementation, this proposal replaces public-log access and hosted passcode sign-in in [scoreboard FR-020c, US9, FR-024, and FR-001a](../001-hackathon-scoreboard/spec.md). It also updates [Launchpad FR-008, FR-008c, and the participant logs clarification](../002-aws-launchpad/spec.md). Update those specs and their linked contracts together with the code.
