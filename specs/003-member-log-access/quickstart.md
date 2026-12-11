# GitHub App Setup and Rehearsal

## One-time setup by the organization owner

Use the scoreboard's HTTPS address once the implementation and callback route are ready for deployment.

1. Open the [organization's New GitHub App form](https://github.com/organizations/Celebration-Dev-Connect/settings/apps/new). Confirm that **Only on this account** names `@Celebration-Dev-Connect`.
2. Choose a name such as **DevConnect Scoreboard**. Set **Homepage URL** to the scoreboard's HTTPS address and **Redirect URI** (callback URL) to that same address plus `/api/auth/github/callback`.
3. Under **Organization permissions**, set **Members** to **Read-only**. Leave repository permissions at **No access**. Keep token expiration enabled and leave webhooks, device flow, and authorization during installation off.
4. With **Only on this account** selected, create the app. If GitHub prompts for a private key before installation, generate one under **Credentials → Key pairs** and store the downloaded `.pem` in a secure vault. Open **Install App** and install it on `Celebration-Dev-Connect`. With no repository permissions, GitHub omits the repository picker.
5. On the app settings page, copy the **Client ID** and generate a **client secret**. Give the deployment owner the client ID and callback URL. Enter the client secret directly into the scoreboard's AWS Secrets Manager configuration, with the deployment owner if needed. The scoreboard deployment uses the client secret for the sign-in code exchange. The private key stays in the vault.
6. Configure Caleb's and Chase's numeric GitHub account IDs in the hosted scoreboard. Each host can confirm their own ID by running `gh api user --jq .id` while signed in as the intended account. Both accounts must be active org owners. The same app and callback serve host and attendee sign-in.

[Register an app](https://docs.github.com/en/apps/creating-github-apps/registering-a-github-app/registering-a-github-app) · [Generate a private key](https://docs.github.com/en/apps/creating-github-apps/authenticating-with-a-github-app/managing-private-keys-for-github-apps#generating-private-keys) · [Install your app](https://docs.github.com/en/apps/using-github-apps/installing-your-own-github-app) · [Configure the callback URL](https://docs.github.com/en/apps/creating-github-apps/registering-a-github-app/about-the-user-authorization-callback-url)

## Rehearsal after implementation

Start with the [isolated local rehearsal](../../scoreboard/README.md#isolated-local-rehearsal).
The local app uses a throwaway Postgres and the offline passcode. The integration suite simulates
GitHub and CloudWatch to test the access rules.

For the hosted rehearsal, use a staging scoreboard with its own database, session-signing key,
sync token, and a deployed test team app that emits a known log entry. Add
`https://<staging-host>/api/auth/github/callback` as an additional redirect URI on the installed
GitHub App and set `GITHUB_CALLBACK_URL` to that exact URL on staging. Use a separate ECS service
if staging on AWS. The production `deploy-scoreboard` command targets the event's production
service regardless of the callback hostname. Keep the host panel open in a separate browser.

| Scenario | Expected result |
| --- | --- |
| Visit the team page and request its logs API in an incognito window | Public team details load. The logs API returns `401` and no log text. |
| Sign in with an active member whose membership is private | GitHub redirects back to the same team. Logs load and are redacted. |
| Sign in with a pending invite or nonmember account | The team page shows the membership requirement. The logs API returns no log text. |
| Sign in from `/host` as Caleb, then Chase | Both can award a milestone and read host logs. |
| Attempt hosted administration as an ordinary member or an owner outside the host list | Host sign-in and direct admin requests are refused. |
| Retry after expiry or rotate the signing key | The old cookie grants no access. Sign-in verifies eligibility again. |
| Disable GitHub sign-in on staging, then rehearse on the backup laptop with internet disconnected | New hosted sign-ins are unavailable, the old hosted passcode is refused, and the backup's local passcode allows scoring and ceremony controls. |
| Run the organizer CLI using its synchronization credential | People and team sync works. The credential is rejected by scoring, host sign-in, and host logs. |
| Run `./launchpad logs` from a test team repo | The URL points to the correct team page and no credential is sent. |

The local rehearsal passed all 20 checks on the production container image. All five applicable
Playwright tests passed against a separate Postgres database, including projector updates, the
ceremony, the attendee team page, and phone accessibility. The hosted rehearsal remains pending.

## AWS cutover

Chase runs the production deployment after the local and staging checks. Create the tagged
`launchpad/xmas26/scoreboard/github-client-secret` in Secrets Manager in `ca-central-1`.
The account IDs, client ID, and callback origin are already in
[`event.json`](../../tools/launchpad-admin/event.json). The deployment command generates and
retains the session-signing key and Launchpad sync token. See the
[scoreboard deployment steps](../../scoreboard/README.md#deploy-to-aws).

## Hosted verification, 2026-12-11

Deployed to AWS with the real GitHub App client secret (stored by Chase) and the redirect URI set
to the new scoreboard origin. Chase's GitHub sign-in at `/host` worked. Signed-out requests to host
data return `401`, and `/api/auth/github/start?purpose=host` redirects to GitHub with the new
callback. Still to check: Caleb's sign-in, and attendee log access from a team page (T014 stays
open until both pass).
