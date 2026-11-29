# DevConnect public and host interfaces

- **Pages hub** The public page shows the four destination cards. The fallback invite card
  tells visitors to message an organizer on Discord. The fallback hackathon card is labeled
  as event details and opens the Church Center event. Each live form can be enabled independently.
- **GitHub interface** The service receives a GitHub OAuth callback, verifies state and the
  authenticated account, and allows the visitor to submit a request. A designated host signs in
  and takes one approval action. GitHub sends the standard membership invitation.
- **RSVP interface** The hub reveals display name and optional dietary text when the signup box
  is checked. The service validates both fields and confirms only a persisted submission.
  Unchecking discards the form values. The host list requires a designated host session.
