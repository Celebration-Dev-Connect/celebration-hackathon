# Validate and release the DevConnect hub

1. Inspect the public site at phone and desktop widths. Confirm the Keynote brand and welcome
   text. Check the group and Discord hrefs and confirm the event destination resolves.
2. Publish only `devconnect-hub/site/` to the organization Pages repository. Confirm the
   repository Pages build succeeds and fetch the published URL from the public internet.
3. Before enabling backend URLs, verify the GitHub OAuth round trip, two host permissions,
   a real test account invitation and acceptance, and no duplicate invitation on retry.
4. After both hosts agree to the RSVP data change, test an RSVP without GitHub, optional dietary
   notes, restricted host access, clearing the checkbox, and a failed submission without a
   success notice.
5. Confirm the deployed link page and private service work with the scoreboard unavailable.
