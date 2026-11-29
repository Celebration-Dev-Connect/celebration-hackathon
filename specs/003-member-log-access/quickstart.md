# GitHub App Setup and Rehearsal

## One-time setup by the organization owner

Use the scoreboard's HTTPS address once the implementation and callback route are ready for deployment.

1. In GitHub, open **Your organizations → Celebration Dev Connect → Settings → Developer settings → GitHub Apps → New GitHub App**.
2. Choose a name such as **DevConnect Scoreboard**. Set **Homepage URL** to the scoreboard's HTTPS address and **Callback URL** to that same address plus `/api/auth/github/callback`.
3. Under **Organization permissions**, set **Members** to **Read-only**. Leave repository permissions at **No access**. Keep token expiration enabled and leave webhooks, device flow, and authorization during installation off.
4. For **Where can this GitHub App be installed?**, choose **Only on this account**. Create the app, open **Install App**, and install it on `Celebration-Dev-Connect`. With no repository permissions, GitHub omits the repository picker.
5. On the app settings page, copy the **Client ID** and generate a **client secret**. Give the deployment owner the client ID and callback URL. Enter the secret directly into the scoreboard's AWS Secrets Manager configuration, with the deployment owner if needed. The scoreboard uses the client secret for the sign-in code exchange and needs no GitHub App private key.

[Register an app](https://docs.github.com/en/apps/creating-github-apps/registering-a-github-app/registering-a-github-app) · [Install your app](https://docs.github.com/en/apps/using-github-apps/installing-your-own-github-app) · [Configure the callback URL](https://docs.github.com/en/apps/creating-github-apps/registering-a-github-app/about-the-user-authorization-callback-url)

## Rehearsal after implementation

Use a staging scoreboard and a test app with a known redacted log entry. Keep the host panel open on a separate browser.

| Scenario | Expected result |
| --- | --- |
| Visit the team page and request its logs API in an incognito window | Public team details load. The logs API returns `401` and no log text. |
| Sign in with an active member whose membership is private | GitHub redirects back to the same team. Logs load and are redacted. |
| Sign in with a pending invite or nonmember account | The team page shows the membership requirement. The logs API returns no log text. |
| Retry after expiry or rotate the attendee signing secret | The old cookie grants no access. Sign-in verifies membership again. |
| Disable attendee sign-in on staging | Attendee logs are unavailable. The host can still read logs through the host panel while AWS is reachable. |
| Run `./launchpad logs` from a test team repo | The URL points to the correct team page and no credential is sent. |

Run the scoreboard unit and integration suites and the Launchpad template shell checks before rehearsal, then record the results alongside the implementation.
