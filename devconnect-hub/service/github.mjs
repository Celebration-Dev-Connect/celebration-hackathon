import { oauthCallbackUrl } from "./public-url.mjs";

const encoder = new TextEncoder();

export function base64url(bytes) {
  return btoa(String.fromCharCode(...bytes))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");
}

export const randomToken = () => base64url(crypto.getRandomValues(new Uint8Array(32)));

async function githubRequest(url, token, body) {
  const response = await fetch(url, {
    method: body === undefined ? "GET" : "POST",
    redirect: "error",
    signal: AbortSignal.timeout(7000),
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      "User-Agent": "Celebration-DevConnect-Onboarding",
      "X-GitHub-Api-Version": "2022-11-28",
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error("GitHub request failed");
  return response.json();
}

export async function verifyLogin(env, code, verifier) {
  const response = await fetch("https://github.com/login/oauth/access_token", {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(7000),
    headers: { Accept: "application/json" },
    body: new URLSearchParams({
      client_id: env.OAUTH_CLIENT_ID,
      client_secret: env.OAUTH_CLIENT_SECRET,
      code,
      code_verifier: verifier,
      redirect_uri: oauthCallbackUrl(env),
    }),
  });
  if (!response.ok) throw new Error("GitHub sign-in failed");
  const { access_token: token } = await response.json();
  if (typeof token !== "string") throw new Error("GitHub sign-in failed");
  const user = await githubRequest("https://api.github.com/user", token);
  if (!validUser(user)) throw new Error("Invalid GitHub account");
  return { id: user.id, login: user.login };
}

export function validUser(user) {
  return (
    Number.isSafeInteger(user?.id) &&
    user.id > 0 &&
    typeof user.login === "string" &&
    /^[A-Za-z0-9-]{1,39}$/.test(user.login)
  );
}

export async function installationToken(env) {
  const pem = env.INVITE_APP_PRIVATE_KEY.replace(/-----[^-]+-----|\s/g, "");
  const key = await crypto.subtle.importKey(
    "pkcs8",
    Uint8Array.from(atob(pem), (byte) => byte.charCodeAt(0)),
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const now = Math.floor(Date.now() / 1000);
  const claims = { iss: env.INVITE_APP_ID, iat: now - 30, exp: now + 120 };
  const encode = (value) => base64url(encoder.encode(JSON.stringify(value)));
  const payload = `${encode({ alg: "RS256", typ: "JWT" })}.${encode(claims)}`;
  const signature = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, encoder.encode(payload));
  const jwt = `${payload}.${base64url(new Uint8Array(signature))}`;
  const result = await githubRequest(
    `https://api.github.com/app/installations/${env.INVITE_INSTALLATION_ID}/access_tokens`,
    jwt,
    { permissions: { members: "write" } },
  );
  if (typeof result?.token !== "string") throw new Error("GitHub invitation app unavailable");
  return result.token;
}

const orgRoot = (env) => `https://api.github.com/orgs/${encodeURIComponent(env.GITHUB_ORG)}`;

export async function membership(env, token, user) {
  const result = await githubRequest(
    `${orgRoot(env)}/memberships/${encodeURIComponent(user.login)}`,
    token,
  );
  return result?.user?.id === user.id ? result : null;
}

export async function existingInvitation(env, token, user) {
  const current = await membership(env, token, user);
  if (current?.state === "active") return "member";
  if (current?.state === "pending") return "invited";

  // Invitations made by ID can be pending before the membership endpoint reflects them.
  // Check the entire pending list before retrying a potentially ambiguous prior send.
  for (let page = 1; page <= 10; page += 1) {
    const pending = await githubRequest(
      `${orgRoot(env)}/invitations?per_page=100&page=${page}`,
      token,
    );
    if (!Array.isArray(pending)) throw new Error("GitHub invitations unavailable");
    if (pending.some((entry) => entry.login?.toLowerCase() === user.login.toLowerCase()))
      return "invited";
    if (pending.length < 100) return null;
  }
  throw new Error("Pending invitation list exceeds the reconciliation limit");
}

export async function inviteAccount(env, token, id) {
  const user = await githubRequest(`https://api.github.com/user/${id}`, token);
  if (!validUser(user) || user.id !== id) throw new Error("GitHub account unavailable");
  const existing = await existingInvitation(env, token, user);
  if (existing) return existing;

  const result = await githubRequest(`${orgRoot(env)}/invitations`, token, {
    invitee_id: id,
    role: "direct_member",
  });
  if (!result?.id) throw new Error("GitHub invitation unavailable");
  return "invited";
}
