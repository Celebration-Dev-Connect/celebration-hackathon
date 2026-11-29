# Validate and release the DevConnect hub

1. Inspect the public site at phone and desktop widths. Confirm the Keynote brand and welcome
   text. Check the group and Discord hrefs and confirm the event destination resolves.
2. Publish only `devconnect-hub/site/` to the organization Pages repository. Confirm the
   repository Pages build succeeds and fetch the published URL from the public internet.
3. Before enabling backend URLs, verify the GitHub OAuth round trip, two host permissions,
   a real test account invitation and acceptance, and no duplicate invitation on retry.
4. After both hosts agree to the RSVP data change, deploy the scoreboard with
   `--rsvp-origin https://celebration-dev-connect.github.io --rsvp-closes-at <UTC timestamp>`.
   Set the site's `rsvpUrl` to the scoreboard's HTTPS address plus `/api/rsvp` after testing the
   endpoint. Rehearse a manual name and an edited GitHub profile name. Confirm that a signup
   creates one un-checked-in person, the note is host-only, exports omit it, and a host can
   clear it through **People → Clear dietary notes** after the event.
5. Confirm that the public hub and private GitHub invitation flow continue with the scoreboard
   offline. The inline RSVP depends on the event scoreboard.
