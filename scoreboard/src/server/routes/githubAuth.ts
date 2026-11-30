import { createHash, randomBytes } from "node:crypto";
import { Router } from "express";
import { z } from "zod";
import type { GitHubConfig } from "../config";
import { AppError } from "../middleware/errors";
import {
  clearGitHubCookie,
  readGitHubCookie,
  setGitHubCookie,
  startGitHubSession,
} from "../middleware/githubSession";

const AUTH_PATH = "/api/auth/github";
const ATTEMPT_COOKIE = "github_attempt";
const ATTEMPT_MS = 10 * 60_000;
const slug = z.string().regex(/^[a-z0-9-]{1,40}$/);
const attemptSchema = z.discriminatedUnion("purpose", [
  z.object({
    purpose: z.literal("host"),
    state: z.string(),
    verifier: z.string(),
    expiresAt: z.number(),
  }),
  z.object({
    purpose: z.literal("logs"),
    team: slug,
    state: z.string(),
    verifier: z.string(),
    expiresAt: z.number(),
  }),
]);
type Attempt = z.infer<typeof attemptSchema>;
const accessToken = z.object({ access_token: z.string().min(1) });
const membership = z.object({
  state: z.string(),
  role: z.string(),
  user: z.object({ id: z.number().int().positive() }),
});

async function verifyMembership(config: GitHubConfig, code: string, attempt: Attempt) {
  const token = await fetch("https://github.com/login/oauth/access_token", {
    method: "POST",
    headers: { Accept: "application/json", "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: config.clientId,
      client_secret: config.clientSecret,
      redirect_uri: config.callbackUrl,
      code_verifier: attempt.verifier,
      code,
    }),
    redirect: "error",
    signal: AbortSignal.timeout(5000),
  });
  if (!token.ok) throw new Error("GitHub token exchange failed");
  const { access_token } = accessToken.parse(await token.json());
  const response = await fetch(`https://api.github.com/user/memberships/orgs/${config.org}`, {
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${access_token}`,
      "X-GitHub-Api-Version": "2022-11-28",
    },
    redirect: "error",
    signal: AbortSignal.timeout(5000),
  });
  if (response.status === 404 || response.status === 403) return;
  if (!response.ok) throw new Error("GitHub membership check failed");
  const member = membership.parse(await response.json());
  if (member.state !== "active") return;
  const userId = String(member.user.id);
  if (attempt.purpose === "host" && (member.role !== "admin" || !config.hostIds.has(userId)))
    return;
  return userId;
}

export function githubAuthRouter(config: GitHubConfig | undefined): Router {
  const router = Router();
  router.use((_req, res, next) => {
    res.set({ "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" });
    if (!config) throw new AppError(503, "GitHub sign-in is unavailable.");
    next();
  });
  if (!config) return router;

  router.get("/start", (req, res) => {
    const { purpose, team } = req.query;
    const state = randomBytes(32).toString("base64url");
    const verifier = randomBytes(32).toString("base64url");
    const common = { state, verifier, expiresAt: Date.now() + ATTEMPT_MS };
    let attempt: Attempt;
    if (purpose === "host" && team === undefined) {
      attempt = { purpose: "host", ...common };
    } else if (purpose === undefined) {
      attempt = { purpose: "logs", team: slug.parse(team), ...common };
    } else {
      throw new AppError(400, "Invalid sign-in destination.");
    }
    setGitHubCookie(res, ATTEMPT_COOKIE, AUTH_PATH, attempt, config.sessionSecret, ATTEMPT_MS);
    const query = new URLSearchParams({
      client_id: config.clientId,
      redirect_uri: config.callbackUrl,
      state,
      code_challenge: createHash("sha256").update(verifier).digest("base64url"),
      code_challenge_method: "S256",
    });
    res.redirect(`https://github.com/login/oauth/authorize?${query}`);
  });

  router.get("/callback", async (req, res) => {
    const attempt = readGitHubCookie(req, ATTEMPT_COOKIE, config.sessionSecret, attemptSchema);
    clearGitHubCookie(res, ATTEMPT_COOKIE, AUTH_PATH);
    if (!attempt) return res.redirect("/?github=retry");
    const destination = attempt.purpose === "host" ? "/host" : `/teams/${attempt.team}`;
    const { code, state } = req.query;
    if (state !== attempt.state || attempt.expiresAt <= Date.now() || typeof code !== "string")
      return res.redirect(`${destination}?github=retry`);
    let userId: string | undefined;
    try {
      userId = await verifyMembership(config, code, attempt);
    } catch {
      return res.redirect(`${destination}?github=unavailable`);
    }
    if (!userId) return res.redirect(`${destination}?github=denied`);
    startGitHubSession(res, config, attempt.purpose, userId);
    res.redirect(`${destination}?github=ok`);
  });
  return router;
}
