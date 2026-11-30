import { base64url } from "./github.mjs";
import { publicPath } from "./public-url.mjs";

const encoder = new TextEncoder();
const decoder = new TextDecoder();
export const sessionName = "__Host-devconnect-session";
export const flowName = "__Host-devconnect-flow";

function decode(value) {
  return Uint8Array.from(atob(value.replaceAll("-", "+").replaceAll("_", "/")), (byte) =>
    byte.charCodeAt(0),
  );
}

async function signingKey(env) {
  if (typeof env.SESSION_SECRET !== "string" || env.SESSION_SECRET.length < 32)
    throw new Error("Missing session secret");
  return crypto.subtle.importKey(
    "raw",
    encoder.encode(env.SESSION_SECRET),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
}

function cookieName(env, name) {
  return env.PUBLIC_BASE_PATH ? name.replace("__Host-", "__Secure-") : name;
}

function cookie(env, name, value, seconds) {
  return `${cookieName(env, name)}=${value}; Max-Age=${seconds}; Path=${publicPath(env, "/")}; Secure; HttpOnly; SameSite=Lax`;
}

export const clearCookie = (env, name) => cookie(env, name, "", 0);

export async function sessionCookie(env, name, fields, seconds) {
  const value = base64url(
    encoder.encode(JSON.stringify({ ...fields, expires: Date.now() + seconds * 1000 })),
  );
  const signature = await crypto.subtle.sign("HMAC", await signingKey(env), encoder.encode(value));
  return cookie(env, name, `${value}.${base64url(new Uint8Array(signature))}`, seconds);
}

export async function readSession(request, env, name) {
  const key = cookieName(env, name);
  const entry = (request.headers.get("Cookie") ?? "")
    .split(";")
    .map((item) => item.trim())
    .find((item) => item.startsWith(`${key}=`));
  if (!entry) return null;
  const [value, signature, extra] = entry.slice(key.length + 1).split(".");
  if (!value || !signature || extra !== undefined) return null;

  try {
    if (
      !(await crypto.subtle.verify(
        "HMAC",
        await signingKey(env),
        decode(signature),
        encoder.encode(value),
      ))
    )
      return null;
    const session = JSON.parse(decoder.decode(decode(value)));
    return Number.isFinite(session.expires) && session.expires > Date.now() ? session : null;
  } catch {
    return null;
  }
}
