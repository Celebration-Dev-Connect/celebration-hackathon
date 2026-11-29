# DevConnect public and host interfaces

- **Pages hub** The public page shows the four destination cards. In the first release, GitHub
  onboarding uses the organizer contact on Discord and the hackathon card opens the existing
  Church Center event. Each replacement flow can be enabled independently.
- **GitHub interface** The service receives a GitHub OAuth callback, verifies state and the
  authenticated account, and allows the visitor to submit a request. A designated host signs in
  and takes one approval action. GitHub sends the standard membership invitation.
- **RSVP interface** The hub reveals display name and optional dietary text when the signup box
  is checked. The service validates both fields and confirms only a persisted submission.
  Unchecking discards the form values. The host list requires a designated host session.
