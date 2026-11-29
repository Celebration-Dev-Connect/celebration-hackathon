# DevConnect public and host interfaces

- **Pages hub** The public page shows the four destination cards. The fallback invite card
  tells visitors to message an organizer on Discord. The hackathon card always offers a separate
  link to the Church Center event for details. Each live form can be enabled independently.
- **GitHub interface** The service receives a GitHub OAuth callback, verifies state and the
  authenticated account, and allows the visitor to submit a request. A designated host signs in
  and takes one approval action. GitHub sends the standard membership invitation.
- **RSVP interface** Checking the signup box reveals an editable display name and optional dietary
  text. Optional GitHub public profile lookup can fill the name. The hub posts JSON with
  `requestId`, `displayName`, and `dietary` to the scoreboard's `POST /api/rsvp`. A `201`
  confirms persistence. Unchecking discards the form values. The scoreboard exposes notes at
  `GET /api/admin/rsvps` and clears them at `DELETE /api/admin/rsvps/dietary` behind host auth.
