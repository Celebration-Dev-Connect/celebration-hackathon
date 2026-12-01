import {
  base64url,
  existingInvitation,
  installationToken,
  inviteAccount,
  membership,
  randomToken,
  validUser,
  verifyLogin,
} from "./github.mjs";
import { oauthCallbackUrl, publicPath } from "./public-url.mjs";
import { clearCookie, flowName, readSession, sessionCookie, sessionName } from "./session.mjs";

const pageHeaders = {
  "Cache-Control": "no-store",
  "Content-Type": "text/html; charset=utf-8",
  "Content-Security-Policy":
    "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
  "Referrer-Policy": "same-origin",
  "X-Content-Type-Options": "nosniff",
};

function escapeHtml(value) {
  return String(value).replace(
    /[&<>"']/g,
    (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char],
  );
}

function page(title, content, status = 200) {
  return new Response(
    `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${title} · DevConnect</title>
<style>html{color-scheme:dark;background:#12161b;color:#eef1f6;font:16px/1.55 system-ui}main{max-width:44rem;margin:3rem auto;padding:0 1rem}h1,h2{font-family:Menlo,monospace;color:#8bcef9}a{color:#8bcef9}button{font:inherit;padding:.5rem;border-radius:.4rem}article{border-top:1px solid #536171;padding:1rem 0}strong,p{overflow-wrap:anywhere}</style>
<main><h1>${title}</h1>${content}</main></html>`,
    { status, headers: pageHeaders },
  );
}

function redirect(url, cookies = []) {
  const response = new Response(null, {
    status: 303,
    headers: { Location: url, "Cache-Control": "no-store" },
  });
  for (const value of cookies) response.headers.append("Set-Cookie", value);
  return response;
}

async function identity(request, env) {
  const session = await readSession(request, env, sessionName);
  return validUser(session) ? session : null;
}

const ownerIds = (env) =>
  String(env.HOST_IDS)
    .split(",")
    .map((id) => id.trim());
const sameOrigin = (request, env) => request.headers.get("Origin") === env.PUBLIC_ORIGIN;
const home = (env) => `<p><a href="${escapeHtml(env.PAGES_URL)}">Back to Dev Connect</a></p>`;

async function startOAuth(env, host) {
  const state = randomToken();
  const verifier = randomToken();
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
  const params = new URLSearchParams({
    client_id: env.OAUTH_CLIENT_ID,
    redirect_uri: oauthCallbackUrl(env),
    state,
    code_challenge_method: "S256",
    code_challenge: base64url(new Uint8Array(hash)),
    allow_signup: String(!host),
  });
  return redirect(`https://github.com/login/oauth/authorize?${params}`, [
    await sessionCookie(env, flowName, { state, verifier, host }, 600),
  ]);
}

async function oauthCallback(request, env, query) {
  const flow = await readSession(request, env, flowName);
  const code = query.get("code");
  const cookies = [clearCookie(env, flowName)];
  if (!flow || !code || query.get("state") !== flow.state)
    return redirect(publicPath(env, flow?.host ? "/host?retry=1" : "/join?retry=1"), cookies);
  try {
    const user = await verifyLogin(env, code, flow.verifier);
    cookies.push(await sessionCookie(env, sessionName, user, 1800));
    return redirect(publicPath(env, flow.host ? "/host" : "/join"), cookies);
  } catch {
    return redirect(publicPath(env, flow.host ? "/host?retry=1" : "/join?retry=1"), cookies);
  }
}

async function notifyOrganizers(env) {
  if (!env.INVITE_DISCORD_WEBHOOK_URL) return;
  try {
    const webhook = new URL(env.INVITE_DISCORD_WEBHOOK_URL);
    if (
      webhook.origin !== "https://discord.com" ||
      webhook.username ||
      webhook.password ||
      !/^\/api\/(?:v10\/)?webhooks\/\d+\/[A-Za-z0-9_-]+$/.test(webhook.pathname)
    ) {
      throw new Error("Invalid Discord webhook configuration");
    }
    webhook.search = "?wait=true";
    const dashboard = new URL(publicPath(env, "/host"), env.PUBLIC_ORIGIN);
    const response = await fetch(webhook, {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(3000),
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        content: `New GitHub organization invite request is waiting for approval. [Open the organizer dashboard](${dashboard})`,
        allowed_mentions: { parse: [] },
      }),
    });
    if (!response.ok) throw new Error("Discord rejected the invitation alert");
  } catch {
    globalThis.console.warn("Discord invitation alert could not be delivered.");
  }
}

async function joinPage(request, env, query) {
  if (env.INVITES_ENABLED !== "true") return page("GitHub invitations are paused", home(env), 503);
  const user = await identity(request, env);
  if (!user) {
    const retry = query.has("retry")
      ? "<p>Sign-in could not be completed. If you just created your account, verify your email in GitHub and try again.</p>"
      : "";
    return page(
      "Join the GitHub organization",
      `${retry}<p><a href="${publicPath(env, "/auth/start")}">Continue with GitHub</a></p>${home(env)}`,
    );
  }
  if (request.method === "POST") {
    if (!sameOrigin(request, env)) return page("Request origin rejected", "", 403);
    const status = (await existingInvitation(env, await installationToken(env), user)) ?? "pending";
    const updatedAt = Date.now();
    const inserted = await env.DB.prepare(
      `INSERT INTO invitations (github_id, login, status, updated_at) VALUES (?, ?, ?, ?)
       ON CONFLICT(github_id) DO NOTHING RETURNING status`,
    )
      .bind(user.id, user.login, status, updatedAt)
      .first();
    if (!inserted) {
      await env.DB.prepare(
        `UPDATE invitations SET login = ?, status = CASE
           WHEN status = 'sending' THEN 'sending'
           WHEN ? = 'member' THEN 'member'
           WHEN status = 'invited' THEN 'invited'
           ELSE ?
         END, updated_at = ? WHERE github_id = ?`,
      )
        .bind(user.login, status, status, updatedAt, user.id)
        .run();
    } else if (inserted.status === "pending") {
      await notifyOrganizers(env);
    }
    return redirect(publicPath(env, "/join"));
  }
  const record = await env.DB.prepare("SELECT status FROM invitations WHERE github_id = ?")
    .bind(user.id)
    .first();
  const messages = {
    pending: "Your request is awaiting organizer approval.",
    sending: "An organizer is sending your invitation.",
    invited: "Your invitation is ready. Accept it from the email sent by GitHub.",
    member: "You are already a member of Celebration Dev Connect.",
    retry: "Your request is awaiting another attempt by an organizer.",
  };
  const status = record
    ? `<p>${messages[record.status]}</p>`
    : `<form method="post" action="${publicPath(env, "/join")}"><button>Request invitation</button></form>`;
  const nextSteps =
    record?.status === "pending"
      ? "<p>Once an organizer approves your request, GitHub will send you an invitation to join Celebration Dev Connect. Check your email and GitHub notifications. The invitation expires 7 days after GitHub sends it.</p>"
      : "";
  return page(
    "Join the GitHub organization",
    `<p>Connected as <strong>@${escapeHtml(user.login)}</strong>.</p>${status}${nextSteps}${home(env)}`,
  );
}

async function reserveInvite(env, id) {
  const now = Date.now();
  return env.DB.prepare(
    `UPDATE invitations SET status = 'sending', updated_at = ?
     WHERE github_id = ? AND (status IN ('pending', 'retry') OR (status = 'sending' AND updated_at < ?))
     RETURNING updated_at`,
  )
    .bind(now, id, now - 120_000)
    .first();
}

async function handleApproval(env, token, id) {
  const reserved = await reserveInvite(env, id);
  if (!reserved) return;
  let status;
  try {
    status = await inviteAccount(env, token, id);
  } catch {
    status = "retry";
  }
  await env.DB.prepare(
    "UPDATE invitations SET status = ?, updated_at = ? WHERE github_id = ? AND status = 'sending' AND updated_at = ?",
  )
    .bind(status, Date.now(), id, reserved.updated_at)
    .run();
}

async function hostPage(request, env, path, query) {
  const user = await identity(request, env);
  if (!user) {
    if (request.method !== "GET") return page("Sign-in required", "", 401);
    const retry = query.has("retry")
      ? "<p>GitHub sign-in could not be completed. Please retry.</p>"
      : "";
    return page(
      "Organizer sign-in",
      `${retry}<p><a href="${publicPath(env, "/auth/start?host=1")}">Sign in with GitHub</a></p>`,
    );
  }
  if (!ownerIds(env).includes(String(user.id))) return page("Organizer access required", "", 403);
  const token = await installationToken(env);
  const owner = await membership(env, token, user);
  if (owner?.state !== "active" || owner?.role !== "admin")
    return page("Organizer access required", "", 403);

  if (request.method === "POST") {
    if (!sameOrigin(request, env)) return page("Request origin rejected", "", 403);
    if (env.INVITES_ENABLED !== "true") return page("GitHub invitations are paused", "", 503);
    const id = Number(path.split("/").at(-1));
    if (!Number.isSafeInteger(id) || id < 1) return page("Invalid request", "", 400);
    await handleApproval(env, token, id);
    return redirect(publicPath(env, "/host"));
  }
  const { results } = await env.DB.prepare(
    "SELECT github_id, login, status, updated_at FROM invitations ORDER BY updated_at DESC",
  ).all();
  const now = Date.now();
  const rows = results
    .map(({ github_id, login, status, updated_at }) => {
      const canSend =
        status === "pending" ||
        status === "retry" ||
        (status === "sending" && now - updated_at > 120_000);
      return `<article><strong>@${escapeHtml(login)}</strong><p>${escapeHtml(status)}</p>${canSend ? `<form method="post" action="${publicPath(env, `/host/invitations/${github_id}`)}"><button>${status === "pending" ? "Approve and send invite" : "Retry invitation"}</button></form>` : ""}</article>`;
    })
    .join("");
  return page("GitHub invitations", rows || "<p>No invitations have been requested.</p>");
}

export default {
  async fetch(request, env) {
    const { pathname, searchParams: query, origin } = new URL(request.url);
    const method = request.method;
    const basePath = env.PUBLIC_BASE_PATH ?? "";
    if (origin !== env.PUBLIC_ORIGIN || !pathname.startsWith(`${basePath}/`))
      return new Response(null, { status: 404 });
    const path = pathname.slice(basePath.length);
    try {
      if (path === "/healthz" && method === "GET") return new Response("ok");
      if (path === "/auth/callback" && method === "GET")
        return await oauthCallback(request, env, query);
      if (path === "/auth/start" && method === "GET") {
        if (!query.has("host") && env.INVITES_ENABLED !== "true")
          return page("GitHub invitations are paused", home(env), 503);
        return await startOAuth(env, query.has("host"));
      }
      if (
        (basePath && path === "/" && method === "GET") ||
        (path === "/join" && (method === "GET" || method === "POST"))
      )
        return await joinPage(request, env, query);
      if (
        (method === "GET" && path === "/host") ||
        (method === "POST" && /^\/host\/invitations\/\d+$/.test(path))
      ) {
        return await hostPage(request, env, path, query);
      }
      return page("Page not found", home(env), 404);
    } catch {
      return page("Dev Connect is temporarily unavailable", home(env), 503);
    }
  },
};
