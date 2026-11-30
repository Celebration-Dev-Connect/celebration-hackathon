# Feature Specification for DevConnect Signup

**Feature** `004-devconnect-signup`  
**Created** 2026-11-29  
**Status** Host approval recorded. Live verification pending.

GitHub organization onboarding and hackathon registration are separate signup flows, each with its
own link and submission. The GitHub onboarding page and approval dashboard are part of a standalone
DevConnect service that remains available after hackathon teardown.

The public GitHub Pages hub uses the latest DevConnect Keynote styling and supplied welcome
copy. It links to GitHub invitations, the December 12 hackathon, the Church Center group,
and Discord. The hackathon card always links to the Dev Connect event page in Church Center.
Checking the separate signup choice reveals the RSVP form when scoreboard intake is available.

## User Scenarios & Testing

### User Story 1 — Request access to the DevConnect GitHub organization

As a DevConnect participant, I want to use my GitHub account to request an invitation before the event. If I am new to GitHub, I want to create an account and return to my request.

**Why this matters**  
Participants can set up GitHub before check-in, and hosts can send an invitation with one approval.

**Independent test**  
Open **Request an invite to the DevConnect GitHub organization**, then connect an existing GitHub account. Repeat by creating a GitHub account during sign-in. In each case, submit the request and verify that a host can send the invitation directly from the request list.

**Acceptance scenarios**

1. The invitation page shows **Continue with GitHub** and explains that GitHub offers account creation. After signing in or creating an account and authorizing the connection, the person returns to the invitation page and sees which GitHub account was connected before submitting.
2. A submission for a connected nonmember creates one request for host review. The confirmation explains that the person will accept the invitation in GitHub once a host sends it.
3. In the host-only request list, the host sees the connected account and selects **Approve and send invite**. The request shows **Invite sent** once GitHub confirms it created the standard member invitation.
4. If GitHub already shows active membership or a pending invitation, the person sees the corresponding status, and the host has no duplicate request to approve.

### User Story 2 — RSVP for the December 12 hackathon

As an attendee, I want to RSVP and optionally tell the hosts about any food allergies or dietary restrictions so they can plan lunch.

**Why this matters**  
Hosts need an attendance count and meal requirements before ordering food. People can attend with or without a GitHub account.

**Independent test**  
Open **Sign up for the December 12 hackathon** and submit a display name and a dietary note. Verify that the attendee sees confirmation and a host finds the RSVP under **Host → People**.

**Acceptance scenarios**

1. The hackathon RSVP form includes **Food allergies or dietary restrictions (optional)**.
2. An attendee can RSVP without GitHub and can leave the dietary field blank. The form confirms the RSVP.
3. Each submission creates an RSVP entry under **Host → People** as awaiting check-in. A host can check in a registrant when they arrive and see the dietary note privately.
4. An attendee can look up a GitHub public profile to fill their name, then edit that value before submitting. Manual entry stays available.

### User Story 3 — Find DevConnect's links in one place

As a community member, I want one public URL for GitHub onboarding, the hackathon, the Church
Center group, and Discord, so I can find the right next step after the event too.

**Independent test**  
Open the GitHub Pages hub while the scoreboard is unavailable. Verify the welcome copy,
approved colors and logo, and the four destinations on a phone and a desktop. An attendee
can still use the existing event channel while the inline RSVP is pending.

### Edge Cases

- If GitHub sign-in is canceled or fails, no invitation request is created. The person can retry the connection. The separate RSVP flow remains available.
- Repeated submissions from the same GitHub account and repeated or simultaneous host approvals must avoid duplicate invitations. A username change after submission must still target the connected GitHub account.
- If GitHub rejects the invitation or the result is uncertain, the host sees that status and can retry after the current GitHub invitation status is checked. The RSVP remains valid.
- Hosts reconcile repeated signups and RSVPs from existing channels before producing a headcount. They can correct or remove an RSVP and its dietary note on request.

## Requirements

### Functional Requirements

- **FR-001** The GitHub organization invitation and hackathon RSVP MUST have separate links and submissions. An RSVP MUST include a display name.
- **FR-002** The invite choice MUST use the GitHub sign-in flow with account creation available. The signup MUST use the account ID and username verified by GitHub and show the connected account before submission. People without a GitHub account MUST be able to complete an RSVP independently.
- **FR-003** The hackathon RSVP form MUST show an optional dietary field. Dietary text MUST be accepted and retained only with an event RSVP.
- **FR-004** Event hosts MUST see online registrations and optional dietary notes in **Host → People**. New online registrations MUST await check-in. Dietary notes MUST be excluded from attendee and projector views, routine exports, logs, and GitHub invitation records. Hosts MUST be able to clear dietary notes after the event.
- **FR-005** The invitation flow MUST show the applicable GitHub status after submission: awaiting host approval, invitation already pending, or already a member. The event flow MUST confirm the RSVP separately.
- **FR-006** Hosts MUST be able to reconcile the event form with existing Planning Center and Discord RSVPs and continue to accept walk-ins.
- **FR-007** Only the designated hosts who are active owners of `Celebration-Dev-Connect` MUST be able to review the GitHub requests and approve them. A single approval MUST send a standard organization invitation to the verified account without requiring host data entry or a separate command. The person MUST accept the invitation in GitHub before membership gives them access.
- **FR-008** The host view MUST show whether a request awaits review, an invitation has been sent, the person is already a member, or a send attempt failed. It MUST allow a safe retry after failure and suppress another invite while a GitHub invitation is pending or membership is active.
- **FR-009** The public invitation link, host approval dashboard, sign-in callback, and pending requests MUST remain available when the hackathon scoreboard is offline or removed. The invitation flow MUST use storage and credentials outside the hackathon deployment.
- **FR-010** The public hub MUST be served by GitHub Pages and show the approved copy, visual styling, and four destinations. Both signup actions MUST clearly communicate whether the dedicated flow or an existing organizer channel is available. Only a successful live write may display a submission confirmation.
- **FR-011** The hackathon card MUST link to the Church Center event separately from the RSVP action. The RSVP MUST allow either a manually entered display name or an editable name filled from a public GitHub profile.
- **FR-012** Online RSVP intake MUST close at the event start on December 12, 2026 at 10:00 a.m. Edmonton time (`2026-12-12T16:00:00Z`).

### Key Entities

- **GitHub invitation request** — GitHub account ID, username, and status for organizer review and invitation delivery.
- **Hackathon RSVP** — Display name and optional private dietary note for the December 12 event.

## Success Criteria

### Measurable Outcomes

- **SC-001** In rehearsal, a person requesting an invite can start with an existing account or create one during GitHub sign-in and return to finish the request.
- **SC-002** In rehearsal, all RSVPs succeed without GitHub sign-in and create zero invitation requests. Completing the invitation flow adds zero RSVPs.
- **SC-003** The hosts can reconcile the rehearsal headcount and see the RSVPs awaiting check-in under **Host → People**. Dietary notes appear only in the protected host view.
- **SC-004** From the request list, a host sends an invitation with one approval. Repeating the action while it is pending produces zero duplicate invitations.
- **SC-005** With the scoreboard unavailable, a rehearsal participant can submit a request and a host can approve it. The request survives a restart of the onboarding service.
- **SC-006** The deployed Pages address loads the hub on phones and desktops. During staged rollout it presents the existing Church Center event and Discord organizer channels until the corresponding private flows are ready.

## Assumptions

- A dedicated organization-owned GitHub Pages site publishes the community hub. A separate service handles GitHub account verification and invitation approvals. The event scoreboard handles RSVP storage and check-in.
- GitHub handles sign-in and account creation. The signup retains only the verified GitHub account ID and username for the invite request. See [GitHub App authorization](https://docs.github.com/en/apps/creating-github-apps/authenticating-with-a-github-app/generating-a-user-access-token-for-a-github-app) and [GitHub sign-in example](https://docs.github.com/en/apps/creating-github-apps/writing-code-for-a-github-app/building-a-login-with-github-button-with-a-github-app).
- The proposed approval action uses a server-side invitation credential with the organization's **Members: write** permission. The scoreboard's sign-in app can keep **Members: read**. Confirm the invite and acceptance flow with test accounts before rollout. See [GitHub's invitation endpoint](https://docs.github.com/en/rest/orgs/members#create-an-organization-invitation) and [GitHub's invitation process](https://docs.github.com/en/organizations/managing-membership-in-your-organization/inviting-users-to-join-your-organization).
- The draft assumes that Planning Center and Discord RSVPs and on-the-day walk-ins continue as documented.

## Constitution Check

| Principle                                                  | Fit                                                                                                                                                                                                                                   |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| I. Community Over Code                                     | People can RSVP without GitHub and attend as walk-ins.                                                                                                                                                                                |
| II. Keep It Stupid Simple                                  | A host sends invitations in one action. The same standalone service handles signup and approval.                                                                                                                                      |
| III. Humans Verify, Software Celebrates                    | Organizers review invite requests. Scoring and milestone verification are outside signup.                                                                                                                                             |
| IV. Disposable By Design                                   | DevConnect's year-round onboarding is outside hackathon teardown. The GitHub account ID supports invitation delivery and prevents duplicates. The approved RSVP amendment governs private, temporary dietary notes. |
| V. Bring Your Own Stack and Your Own AI, With a Paved Road | Signup works without AI or a development stack.                                                                                                                                                                                       |
| VI. Theme Is a Costume                                     | The RSVP form identifies the specific event and date.                                                                                                                                                                                 |
| VII. Two Hosts Can Run It                                  | Either host can reconcile the RSVP list and process invitations.                                                                                                                                                                      |

Caleb confirmed both hosts' approval for GitHub sign-in and retention of the verified username
and numeric account ID in the standalone invitation service. Both hosts also approved the inline
RSVP and temporary dietary notes under the
[Event RSVP Data amendment](../../.specify/memory/constitution.md#event-rsvp-data). The manual invite process
is documented in the [scoreboard specification](../001-hackathon-scoreboard/spec.md) and the
[Launchpad specification](../002-aws-launchpad/spec.md).
