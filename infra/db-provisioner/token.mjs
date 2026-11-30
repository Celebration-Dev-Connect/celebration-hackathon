// @ts-check
// Verifies a GitHub Actions OIDC ID token and derives the team slug from its `repository` claim
// (contracts/db-provisioner.md, research R13). No dependencies: node:crypto does the RS256 check.

import { createPublicKey, verify } from "node:crypto";

export const ISSUER = "https://token.actions.githubusercontent.com";
export const AUDIENCE = "launchpad-db-provision";
export const JWKS_URL = `${ISSUER}/.well-known/jwks`;
const SLUG = /^[a-z0-9]([a-z0-9-]{0,38}[a-z0-9])?$/;
const SKEW_SECONDS = 60;

/** Thrown for any failed check. The caller only ever learns "denied", never which check. */
export class DeniedError extends Error {
  /** @param {string} reason for the function's own log */
  constructor(reason) {
    super(reason);
    this.name = "DeniedError";
  }
}

/**
 * @typedef {{ kid?: string, kty?: string, n?: string, e?: string }} Jwk
 * @typedef {{ keys: Jwk[] }} Jwks
 * @typedef {{
 *   org: string,
 *   orgId: string | number,
 *   prefix: string,
 *   now?: () => number,
 *   fetchJwks?: () => Promise<Jwks>,
 * }} VerifierOptions
 * @typedef {{ slug: string, repository: string, runId: string }} Caller
 */

/** @returns {Promise<Jwks>} */
async function fetchGithubJwks() {
  const res = await fetch(JWKS_URL, { signal: AbortSignal.timeout(10_000) });
  if (!res.ok) throw new Error(`JWKS fetch failed: ${res.status}`);
  return /** @type {Jwks} */ (await res.json());
}

/** @param {string} part */
function decodeJson(part) {
  try {
    return JSON.parse(Buffer.from(part, "base64url").toString("utf8"));
  } catch {
    throw new DeniedError("malformed token");
  }
}

/** @param {string} text */
function escapeRegExp(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * One verifier per warm container: it caches GitHub's keys and refetches once on an unknown `kid`.
 * @param {VerifierOptions} options
 * @returns {(token: unknown) => Promise<Caller>}
 */
export function createTokenVerifier(options) {
  const { org, orgId, prefix } = options;
  const now = options.now ?? (() => Math.floor(Date.now() / 1000));
  const fetchJwks = options.fetchJwks ?? fetchGithubJwks;
  const repoPattern = new RegExp(`^${escapeRegExp(org)}/${escapeRegExp(prefix)}-(.+)$`);
  /** @type {Map<string, import("node:crypto").KeyObject>} */
  const keys = new Map();

  /** @param {boolean} refresh */
  async function loadKeys(refresh) {
    if (keys.size && !refresh) return;
    const jwks = await fetchJwks();
    keys.clear();
    for (const jwk of jwks.keys ?? []) {
      if (jwk.kty !== "RSA" || typeof jwk.kid !== "string") continue;
      keys.set(jwk.kid, createPublicKey({ key: /** @type {any} */ (jwk), format: "jwk" }));
    }
  }

  /** @param {string} kid */
  async function keyFor(kid) {
    await loadKeys(false);
    if (!keys.has(kid)) await loadKeys(true);
    const key = keys.get(kid);
    if (!key) throw new DeniedError("unknown signing key");
    return key;
  }

  return async function verifyGithubToken(token) {
    if (typeof token !== "string") throw new DeniedError("no token");
    const parts = token.split(".");
    if (parts.length !== 3) throw new DeniedError("malformed token");
    const [h, p, s] = /** @type {[string, string, string]} */ (parts);

    const header = decodeJson(h);
    if (header?.alg !== "RS256") throw new DeniedError(`algorithm ${header?.alg} not allowed`);
    if (typeof header.kid !== "string") throw new DeniedError("no key id");
    const key = await keyFor(header.kid);
    const signed = verify("RSA-SHA256", Buffer.from(`${h}.${p}`), key, Buffer.from(s, "base64url"));
    if (!signed) throw new DeniedError("bad signature");

    const claims = decodeJson(p);
    const t = now();
    if (claims.iss !== ISSUER) throw new DeniedError("wrong issuer");
    const aud = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
    if (!aud.includes(AUDIENCE)) throw new DeniedError("wrong audience");
    if (typeof claims.exp !== "number" || claims.exp + SKEW_SECONDS < t)
      throw new DeniedError("expired");
    if (typeof claims.nbf === "number" && claims.nbf - SKEW_SECONDS > t)
      throw new DeniedError("not yet valid");
    if (typeof claims.iat === "number" && claims.iat - SKEW_SECONDS > t)
      throw new DeniedError("issued in the future");
    if (String(claims.repository_owner_id) !== String(orgId))
      throw new DeniedError("wrong owner id");

    const repository = String(claims.repository ?? "");
    const slug = repository.match(repoPattern)?.[1];
    if (!slug || !SLUG.test(slug)) throw new DeniedError(`repository ${repository} not allowed`);
    if (slug === "scoreboard") throw new DeniedError("scoreboard is reserved");

    return { slug, repository, runId: String(claims.run_id ?? "") };
  };
}
