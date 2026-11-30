# Feature Specification: Hackathon Scoreboard: Host Admin & Live Projector Leaderboard

**Feature Branch**: `001-hackathon-scoreboard`

**Created**: 2026-11-28 · **Revised**: 2026-11-28 (constitution v2.0.0: theme packs, two winner tracks, two hosts)

**Status**: Draft

**Input**: User description: "Scoring admin + live projector leaderboard for DevConnect hackathons, first used at the Christmas 2026 edition (Dec 12, ~15 people, 4–5 teams). Hosts register teams and award verified milestones from a catalog with 1st ×1.5 / 2nd ×1.25 / rest ×1.0, give bonus points, undo mistakes, and run timed surprise challenges. The projector shows rankings, celebrations, and countdowns. The trophy goes to most points; judges choose a separate Judges' Pick and other awards revealed in a closing ceremony. Theme-neutral core with a swappable theme pack (2026: the Christian Christmas story). No auth beyond a shared passcode. Reuse the RIZN app's stack."

> In the 2026 theme pack the app is presented as **"The Star Board"**, but nothing in the core uses that name.

> [Spec 003](../003-member-log-access/spec.md) governs hosted sign-in and access to team logs.

## Clarifications

### Session 2026-11-28

- Q: On event day, where should the scoreboard run: on a laptop at the venue, or hosted on AWS? → A: Hosted on AWS as the primary, with the laptop setup rehearsed as the backup. It may run in the same container cluster as the teams' apps (the Launchpad).
- Q: How should a theme pack be loaded into the scoreboard? → A: As a folder in the repo (a settings file plus sound and art files), chosen by a setting and loaded at startup. Hosts may still make last-minute milestone tweaks in the admin screen.
- Q: Should judged awards be given to a whole team, or can some go to one person? → A: Each award's type is set in the theme. Judged awards and Most Points always go to a team. Separately, **side prizes** (door-prize style, not part of the competition, e.g. newest newcomer) go to one person and carry no points.
- Q: Should attendees be able to open the leaderboard on their own phones? → A: Yes. A read-only phone view, opened from a QR code on the projector, shows the standings and each team's done and not-done milestones. No celebrations or sound.
- Q (from the Launchpad clarification, spec 002): How do hosts see and manage team apps, and how do teams see their logs? → A: A Launchpad panel in host admin shows every team app and offers Restart, Take offline / Bring back, and Reset database. Active DevConnect GitHub members can sign in to read redacted logs in the attendee view.

### Session 2026-11-28 (sign-up and registration)

- Q: How should people sign up for the hackathon before the event? → A: Any of three ways: RSVP to the event on the church's Planning Center Online (PCO) Groups page, RSVP to the Discord event, or just show up (walk-ins are welcome). Hosts combine the lists by hand. The scoreboard does not connect to PCO or Discord.
- Q: How should each person's GitHub username be collected and the person added to the org? → A: Both early and at check-in. Before the event, people send their GitHub username (Discord thread or a message to a host), and hosts add them to the scoreboard's people list as they arrive. At 9:45 check-in, walk-ins and stragglers are added on the spot. One organizer command reads the people list and sends GitHub org invites to everyone not yet in the org. It is safe to re-run.
- Q: What happens when someone arrives with no GitHub account? → A: Hosts help them create one at check-in, but nobody is ever blocked. A GitHub account is not needed to be on a team or to compete. It is only needed to use the Launchpad deploy pipeline, and someone without one can pair with a teammate who has one. Anyone may also build anything and demo from their own laptop with no GitHub account at all.
- Q: Besides name and GitHub username, what should hosts record about each person? → A: Nothing else. Experience level and AI tools are asked out loud at team formation, and hosts pick side-prize winners (e.g. newest newcomer) from what they know.
- Q: After the event, should participants stay in the GitHub org, and should team repos be kept? → A: Everyone stays in the org, and team repos stay open for editing so teams can keep working. Only AWS is torn down (spec 002), so deploys stop working after teardown.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Award a milestone and see the leaderboard update (Priority: P1)

A host checks a team's first live deployment, opens the admin screen on their phone, picks the
team and the milestone `first-live-url` (shown as "⭐ Star in the East" in the 2026 theme), and
taps Award. Within two seconds the projector shows the new score and ranking.

**Why this priority**: This is the core loop of the event. Even with no animations, a live ranked
list that hosts update from their phones is a working scoreboard.

**Independent Test**: Seed two teams and three milestones, award from a phone, and confirm the
projector shows the correct totals and order.

**Acceptance Scenarios**:

1. **Given** no team has `first-live-url` (base 40), **When** a host awards it to Team A, **Then**
   Team A receives 60 points (×1.5), labelled 1st.
2. **Given** Team A has it, **When** it is awarded to Team B, **Then** Team B receives 50 (×1.25),
   labelled 2nd. A third team receives 40.
3. **Given** Team A already has it, **When** a host tries again, **Then** the system refuses with
   a clear message.
4. **Given** an award was a mistake, **When** a host undoes it, **Then** its points are removed,
   and order and points for later completions of that milestone are recalculated.

---

### User Story 2 - Register people, check them in, and form teams (Priority: P1)

Hosts add **people** to the scoreboard any time before or during the event: display name and
GitHub username (if known). People exist without a team. Before the event, hosts add RSVPs as
usernames come in. At check-in (9:45), a host finds each arriving person and marks them **checked
in**, or adds walk-ins on the spot. The people list shows who still has no GitHub username or
org invite. At team formation (10:40), a host creates each team (name, color, emoji) and assigns
checked-in people to it. Teams can be edited at any time.

**Independent Test**: Add 12 people (3 without usernames), check in 10, add 2 walk-ins, then form 5
teams from checked-in people, all from a phone. Teams appear on the projector at 0 points.

**Acceptance Scenarios**:

1. **Given** an empty event, **When** a host adds a person with a name and no GitHub username,
   **Then** they appear in the people list flagged "needs GitHub username".
2. **Given** a listed person arrives, **When** a host taps Check in, **Then** they're marked
   checked in. A walk-in can be added and checked in in one step.
3. **Given** checked-in people without a team, **When** a host creates a team and picks members
   from them, **Then** those people move into the team. Unassigned people stay in the list.
4. **Given** an empty event, **When** a host adds a team with 3 members, **Then** it appears on
   the projector with its color and emoji.
5. **Given** a team exists, **When** a host renames it, **Then** the projector updates without a
   reload.
6. **Given** a solo participant, **When** a one-member team is created, **Then** it is scored like
   any other team.
7. **Given** a person with no GitHub username, **When** a host assigns them to a team, **Then** it
   is allowed. The person is flagged "no GitHub" for hosts, and the team competes normally.

---

### User Story 3 - Theme pack (Priority: P1)

An organizer prepares the event by supplying a theme pack (event name, tagline, colors, fonts,
background art, sounds, category display names, award names, UI wording) and a milestone catalog
(neutral ids + base points + category + celebration level, with themed display names and flavor
text from the theme). Swapping in a different theme pack changes every word, color, and sound on
screen without touching code or data structures.

**Why this priority**: Required by Constitution VI, and the 2026 event can't look right without it.

**Independent Test**: Run the app with the 2026 Christmas pack and with a plain "default" pack;
confirm all visible wording, colors, and sounds change while the same award history and totals
display correctly in both.

**Acceptance Scenarios**:

1. **Given** the Christmas 2026 pack, **When** the projector loads, **Then** it shows the event
   name, themed category and milestone names, and themed sounds.
2. **Given** the default pack, **When** the same data is shown, **Then** no Christmas wording,
   art, or sound appears anywhere.
3. **Given** a theme pack omits a display name, **Then** the neutral name from the catalog is
   shown instead of an error.

---

### User Story 4 - Celebrations on the projector (Priority: P2)

When a team is FIRST on a milestone, the projector takes over the screen for 5–8 seconds with the
team's name and color, the milestone's themed name, the points, a particle effect, and a fanfare
(all from the theme pack). 2nd place gets a 2–3 second banner with a different sound. Everyone
else gets a corner toast. Celebrations play automatically and queue, so nobody has to operate the
projector.

**Independent Test**: Award three milestones within 2 seconds; confirm the celebrations play in
order without overlapping and the leaderboard is correct afterwards.

**Acceptance Scenarios**:

1. **Given** sound is on, **When** a 1st-place award is made, **Then** a full-screen celebration
   with sound plays and returns to the leaderboard by itself.
2. **Given** three awards arrive together, **Then** they play one after another in award order.
3. **Given** reduced-motion is on, **Then** celebrations show a static card with no particles.
4. **Given** mute is on, **Then** nothing plays sound.
5. **Given** a host taps Skip or Replay on their phone, **Then** the projector skips the current
   celebration or replays the chosen one.

---

### User Story 5 - Bonus points and surprise challenges (Priority: P2)

Hosts award ad-hoc points with a reason and a bonus type from the theme's list (e.g. `helping-hand`,
shown as "Good Samaritan"). Hosts post a timed surprise challenge (theme name: "Stocking Stuffer")
that appears on the projector with a countdown, then award it like a milestone, including 1st/2nd
multipliers.

**Independent Test**: Post a 20-minute challenge, see it count down, award it to two teams, end it.

**Acceptance Scenarios**:

1. **Given** a host awards +25 `helping-hand`, **Then** the team total rises by 25, the themed
   reason appears in the ticker, and no multiplier applies.
2. **Given** a challenge is posted with a 20-minute timer, **Then** the projector shows its title,
   points, and remaining time.
3. **Given** the timer hits zero, **Then** the projector shows "time's up" (themed wording), and
   hosts can still award late at their discretion.
4. **Given** a negative correction with a reason, **Then** it is applied and never celebrated.

---

### User Story 6 - Countdowns, open firsts, and scoring close (Priority: P2)

The projector shows a countdown to scoring close and a panel of milestones whose 1st or 2nd bonus
is still unclaimed. When scoring closes, awarding is locked (a host can unlock it), and the
leaderboard is labelled final.

**Acceptance Scenarios**:

1. **Given** scoring closes at 3:55 PM, **When** it is 2:55 PM, **Then** the projector shows 1:00:00.
2. **Given** a milestone gets its first completion, **Then** it leaves the "1st still open" list;
   after its second completion it leaves the panel.
3. **Given** under 10 minutes remain, **Then** the countdown becomes visually prominent.
4. **Given** scoring is closed, **When** a host tries to award, **Then** it is refused unless they
   unlock scoring.

---

### User Story 7 - Awards ceremony and side prizes (Priority: P2)

The theme pack defines the award categories, and each has one of three types:

- **Most Points** (computed, team): the trophy, given to the final leaderboard leader.
- **Judged** (team): e.g. Judges' Pick (theme: "The Magi's Choice"). Judges decide on paper with
  the published rubric, and a host enters each winning team.
- **Side prize** (person, no points): door-prize style fun outside the competition, e.g. "newest
  newcomer" or "best ugly sweater". A host picks the member, or for a random-draw side prize the
  app picks a random checked-in person on screen. In the ceremony, a host steps through the awards from their phone. Each award
shows a build-up screen, then the winning team in full-screen celebration. Most Points is revealed
last.

**Why this priority**: The finale matters, but it can be done by voice in a pinch.

**Independent Test**: Define 4 awards, enter 3 judged winners, step through the ceremony, and
confirm Most Points matches the leaderboard leader.

**Acceptance Scenarios**:

1. **Given** judged winners are entered, **When** the ceremony has not started, **Then** the
   projector does not show them.
2. **Given** the ceremony is running, **When** the host taps Next, **Then** the next award is
   built up, then revealed.
3. **Given** two teams tie on points, **Then** the tie-break (earliest to reach the score) decides
   Most Points, and the ceremony says it was a tie-break.
4. **Given** a side prize "Newest Newcomer", **When** a host picks a member, **Then** the ceremony
   shows that person's name with their team, and no team's points change.
5. **Given** a random-draw side prize, **When** the host taps Draw, **Then** the projector animates
   through registered names and lands on one. The host can redraw (e.g. if the person has left).

---

### User Story 8 - Rehearsal, export, import, and reset (Priority: P3)

Hosts can run a rehearsal, export all event data as one file, import an export (to move to the
backup laptop), and reset teams, awards, and winners
while keeping the catalog, theme, and settings.

**Acceptance Scenarios**:

1. **Given** a rehearsal was run, **When** a host resets with confirmation, **Then** the board is
   empty and the catalog remains.
2. **Given** an event in progress, **When** the app restarts, **Then** all data is intact.
3. **Given** an export from the AWS-hosted app, **When** a host imports it on the backup laptop,
   **Then** the backup shows the same teams, awards, and totals.

### User Story 9 - Attendee phone view (Priority: P3)

Attendees scan a QR code on the projector to open a read-only phone page. It shows the standings,
and tapping a team shows that team's completed milestones and the ones still to do (with each
milestone's plain description and "1st/2nd still open" markers). It has no celebrations, no sound,
and no write actions.

**Why this priority**: It spares the two hosts constant "what's left for us?" questions, but the
event works without it.

**Independent Test**: Scan the projector's QR code on a phone, open a team, and confirm its
done/to-do list matches the admin view after a new award.

**Acceptance Scenarios**:

1. **Given** the projector is showing, **When** an attendee scans its QR code, **Then** a
   phone-sized standings page opens with no passcode.
2. **Given** an attendee opens their team, **Then** they see done and not-done milestones, and
   which ones still have a 1st or 2nd bonus open.
3. **Given** a new award is made, **Then** the phone view reflects it within 10 seconds.
4. **Given** judged winners are entered but not revealed, **Then** the phone view does not show them.
5. **Given** a team's app crashes, **When** an attendee opens the team page, **Then** the app
   status is public, and an active org member can sign in to read the recent redacted logs.

### User Story 10 - Launchpad panel for hosts (Priority: P3)

In the host admin screen, a Launchpad panel lists every team's deployed app: its address, whether
it's running, when it last deployed, a health check result, its database size, and a link to recent
logs. A host checks it on their phone when a team says "our app is broken", without opening AWS.
Each team has three actions: **Restart**, **Take offline / Bring back**, and **Reset database**
(with confirmation).

**Why this priority**: It saves Chase trips to the AWS console during the day, but the AWS console
and status command still work without it.

**Independent Test**: With two test team apps deployed (one healthy, one stopped), open the panel
and confirm both show the correct state. Redeploy one and confirm its last-deploy time updates.

**Acceptance Scenarios**:

1. **Given** team apps are deployed, **When** a host opens the Launchpad panel, **Then** each team
   shows its address, running state, last deploy time, and health.
2. **Given** a team app has crashed, **Then** the panel marks it unhealthy and links its recent logs.
3. **Given** the scoreboard is running on the backup laptop (no AWS access), **Then** the panel says
   "Launchpad status unavailable here" and everything else works.
4. **Given** a team's app address appears in the panel, **When** the host taps "use as team URL",
   **Then** it's saved as that team's app URL (FR-001).
5. **Given** a team app is stuck, **When** a host taps Restart, **Then** the app restarts and the
   panel shows it healthy again within a few minutes.
6. **Given** inappropriate content is live, **When** a host taps Take offline, **Then** the URL stops
   serving the app within a minute and stays offline through any redeploy until a host taps Bring
   back.
7. **Given** a host taps Reset database and confirms by typing the team's name, **Then** that
   team's database is emptied and no other team's database is touched.
8. **Given** any panel action, **Then** it's recorded with the time and which action (no user
   accounts, so not who).

### Edge Cases

- Two hosts award the same milestone to different teams in the same second: the award the system
  records first is 1st; both hosts see the resulting order.
- An undone award whose celebration hasn't played yet is removed from the queue.
- Reloading the projector loads current state and does not replay old celebrations.
- If the projector loses connection, it shows a small "reconnecting" indicator and catches up.
- If AWS or venue internet fails mid-event, hosts export the latest data (or use the last periodic
  export), import it on the backup laptop, and switch the projector.
- Deleting a team with points requires confirmation and removes its awards.
- Long team names are shortened on the projector and shown in full in admin.
- A theme pack with a missing sound or image falls back to silence or a plain color, never an error.

## Requirements *(mandatory)*

### Functional Requirements

**Core (theme-neutral)**

- **FR-000**: Hosts MUST be able to add, edit, and remove **people** (display name, optional GitHub
  username) at any time, before or during the event, without a team. Each person has a checked-in
  flag that hosts toggle at the door, and a GitHub status (no username / username entered / org
  invite sent / in org) that the invite command updates. Hosts MUST be able to filter the list by
  "needs username", "not checked in", and "no team". Search by name MUST work on a phone. No other
  personal details (experience, email, contact, dietary, etc.) are stored about a person.
- **FR-001**: Hosts MUST be able to create, edit, and delete teams with name, color, emoji, and
  1–4 members chosen from the people list (normally checked-in people without a team). A GitHub
  username MUST NOT be required to join a team or earn any points or award. Even a team where nobody
  has GitHub (demoing from a laptop) is a full participant. At least 8 teams MUST be supported. A team
  MAY have an app URL (from the Launchpad or anywhere), shown as a link and QR code on the
  projector and attendee phone view. A team MAY also have a repo link, shown in the phone view.
- **FR-001a**: The scoreboard MUST give the Launchpad's organizer commands a dedicated credential and a scoped
  way to read people (name, GitHub username, GitHub status) and teams (name, slug, members), and to
  write back each person's GitHub status and each team's repo link (spec 002, FR-012 and
  FR-012c).
- **FR-002**: The milestone catalog MUST define each milestone by a stable neutral id, neutral
  name, category id, base points, host verification hint, and celebration level (big / normal).
- **FR-003**: Hosts MUST be able to add, edit, or hide milestones before and during the event.
- **FR-004**: Milestone awards MUST apply completion-order multipliers (1st ×1.5, 2nd ×1.25, rest
  ×1.0, rounded to whole points). The multipliers MUST be event settings, not hard-coded.
- **FR-005**: The system MUST refuse a duplicate milestone award to the same team.
- **FR-006**: Hosts MUST be able to award bonus points (positive or negative) with a required
  reason and a bonus type id. Bonuses MUST have no multiplier.
- **FR-007**: Hosts MUST be able to undo any award; undoing a milestone award MUST recalculate
  order and points for later completions of that milestone.
- **FR-008**: Every award MUST record team, milestone or bonus type, reason, points, order, and time.
- **FR-009**: Hosts MUST be able to run one surprise challenge at a time (title, description, base
  points, duration). It is scored like a milestone, with multipliers.
- **FR-010**: Hosts MUST be able to set the scoring close time and close or reopen scoring.

**Theme pack**

- **FR-011**: All visible wording, colors, fonts, art, sounds, category display names, milestone
  display names and flavor text, bonus type names, award names, and the app's display name MUST
  come from a theme pack selected by configuration.
- **FR-012**: Code, schema, ids, and API names MUST NOT contain theme wording.
- **FR-013**: A missing theme value MUST fall back to the neutral value. A "default" plain theme
  MUST ship alongside the Christmas 2026 theme.
- **FR-013a**: Each theme pack MUST be one folder in the repo (a settings file + sound/art files),
  selected by configuration and loaded at startup, together with its starting milestone catalog.
  There is no theme upload or editing screen. Changing a theme means editing files and redeploying.
- **FR-013b**: Milestone edits made in admin (FR-003) MUST be saved in event data and MUST win over
  the theme folder's starting catalog. A reset MUST NOT undo them unless a host chooses "reload
  catalog from theme".

**Projector**

- **FR-014**: The projector MUST show all teams ranked by total, with color, emoji, name, total,
  and milestones completed. Rank changes animate unless reduced-motion is on.
- **FR-015**: The projector MUST show a recent-awards ticker (last 5–8), the active challenge with
  countdown, the scoring-close countdown, and the open-firsts panel.
- **FR-016**: Changes made in admin MUST appear on the projector within 2 seconds.
- **FR-017**: Celebration levels: 1st → full-screen 5–8 s with sound (grander for "big"
  milestones); 2nd → banner 2–3 s; others and bonuses → toast; negatives → nothing.
- **FR-018**: Celebrations MUST play automatically, queue in award order, and never overlap.
- **FR-019**: Hosts MUST be able to mute/unmute, toggle reduced-motion, skip, and replay from the
  admin screen.
- **FR-020**: Reloading the projector MUST NOT replay past celebrations.

**Attendee phone view**

- **FR-020a**: The system MUST offer a read-only, phone-first attendee view (no passcode) with
  standings and per-team done/not-done milestones, reachable from a QR code shown on the projector.
- **FR-020b**: The attendee view MUST NOT play celebrations or sound and MUST NOT show unrevealed
  winners. It MUST update within 10 seconds of a change.
- **FR-020c**: The attendee view MUST show each team's app status publicly. Access to its last 200
  log lines MUST require a valid GitHub session for an active DevConnect member, including at the
  logs API. Logs MUST be read-only, refresh on demand, and mask database connection strings and
  common secret-key formats by pattern. The view MUST remind members to keep secrets and personal
  data out of logs.

**Awards ceremony**

- **FR-021**: Award categories come from the theme pack. Each has a type: `most-points` (computed,
  team), `judged` (team), or `side-prize` (one person). A side prize may be marked `random-draw`.
- **FR-022**: Hosts MUST be able to enter a winning team (and optional note) per judged award, and
  a winning member per side prize (or run the random draw). Judged results and side prizes MUST
  NOT change points.
- **FR-022a**: Side prizes MAY be given at any time during the day (e.g. at lunch), not only in the
  closing ceremony.
- **FR-023**: Hosts MUST be able to step through a ceremony in a set order, with Most Points last.
  Winners stay hidden from the projector until revealed.

**Launchpad panel**

- **FR-030**: The host admin MUST include a Launchpad panel listing each team app's address,
  running state, last deploy time, health, database size, and a link to recent logs, refreshed at
  least every 30 seconds or on demand.
- **FR-031**: The panel MUST offer exactly three actions per team: Restart, Take offline / Bring
  back, and Reset database (confirmed by typing the team name). It uses the Launchpad's limited
  permission (spec 002, FR-008a) and MUST NOT offer deploy, teardown, or any other AWS change. Every
  action is recorded with its time. Labels come from the theme pack like everything else.
- **FR-032**: When AWS isn't reachable (backup laptop, outage), the panel MUST show "unavailable"
  without affecting any other scoreboard feature.

**Operations**

- **FR-024**: Interactive hosted write actions MUST require sessions for the two configured
  DevConnect organization owners. The offline LAN backup MUST support a local host passcode. The
  projector MUST remain public. The scoreboard MUST keep no user accounts.
- **FR-025**: The admin screen MUST be fully usable on a phone.
- **FR-026**: Data MUST survive an app restart. Hosts MUST be able to export all data and reset
  the event (keeping catalog, theme, and settings) with confirmation.
- **FR-027**: On event day the app MUST be hosted on AWS so host phones and the projector reach it
  over any network. It MAY run in the same container cluster as the Launchpad team apps. The same
  build MUST also run on one laptop with no internet (all theme assets bundled), as a rehearsed
  backup.
- **FR-029**: Hosts MUST be able to move the event from AWS to the backup laptop by importing the
  latest export, so no awards are lost.

### Key Entities

- **Team**: name, unique slug, color, emoji, members, optional app URL, optional repo link, created
  time; total points derived.
- **Person**: display name, optional GitHub username, checked-in flag, GitHub status (none /
  entered / invited / in org), optional team (at most one). Random-draw side prizes draw from
  checked-in people.
- **Category**: neutral id and name, sort order.
- **Milestone**: neutral id and name, category, base points, verification hint, celebration level,
  visible flag.
- **Challenge**: title, description, base points, start, duration, active flag.
- **Award**: team, milestone *or* challenge *or* bonus type, reason, order, points, time, undone flag.
- **Award Category**: neutral id, type (most-points / judged / side-prize), random-draw flag,
  ceremony order.
- **Award Winner**: award category, team (most-points / judged) *or* member (side-prize), note,
  revealed flag.
- **Theme Pack**: a repo folder holding display strings keyed by neutral ids, palette, fonts, art,
  sounds, and a starting milestone catalog; read-only at runtime.
- **Event Settings**: theme pack id, multipliers, scoring close time, scoring open flag, host
  passcode, mute and reduced-motion state, ceremony state.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A host can award a milestone in under 15 seconds from opening the admin screen on a
  phone.
- **SC-002**: The projector reflects every award within 2 seconds, every time in rehearsal.
- **SC-003**: Point totals match a hand calculation for every team at the end of rehearsal.
- **SC-004**: Five teams can be formed from checked-in people in under 5 minutes total, and a host
  can check in an arriving person (or add a walk-in) in under 30 seconds.
- **SC-005**: Team names and totals are readable from the back row (~5% of screen height).
- **SC-006**: No celebration overlaps or is lost during the event, and no host has to touch the
  projector laptop between 10:00 and 4:00.
- **SC-007**: Switching from the Christmas theme to the default theme takes no code changes.
- **SC-008**: In a post-event poll, most attendees say the leaderboard made the day more fun.

## Assumptions

- Two trusted hosts (Chase and Caleb). The award history is the only audit trail needed.
- The venue has a projector with HDMI and audio the laptop can connect to.
- Host phones reach the AWS-hosted app over venue Wi-Fi or mobile data. The backup laptop is used
  only if AWS or venue internet fails, and phones then join a travel router.
- Stack follows the constitution (RIZN stack). Proven RIZN pieces such as the countdown, reveal,
  passcode session, and big-screen layout may be adapted.
- The 2026 milestone catalog and theme wording come from `docs/challenges.md`.
- Sign-up happens outside the scoreboard: RSVPs on the church's Planning Center Online Groups event
  page or the Discord event, or walk-ins. Hosts combine these by hand. Expected numbers come from
  the RSVP counts.
- Out of scope: self-registration, PCO or Discord integration, automated GitHub/CI detection, accounts, multi-event history,
  in-app judge scoring forms (judges use paper and the published rubric).
