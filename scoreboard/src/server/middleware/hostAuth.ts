import { timingSafeEqual } from "node:crypto";
import type { CookieOptions, Request, RequestHandler } from "express";
import type { Config } from "../config";
import { AppError } from "./errors";
import { gitHubSession } from "./githubSession";

export const HOST_COOKIE = "host";
export const HOST_SESSION_MS = 24 * 60 * 60 * 1000;

export function passcodeMatches(given: unknown, expected: string | undefined): boolean {
  if (typeof given !== "string" || !expected) return false;
  const a = Buffer.from(given.trim());
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function hostCookieOptions(secure: boolean): CookieOptions {
  return {
    httpOnly: true,
    sameSite: "lax",
    secure,
    signed: true,
    path: "/",
    maxAge: HOST_SESSION_MS,
  };
}

export function hasHostSession(req: Request, config: Config): boolean {
  if (config.authMode === "hosted") return gitHubSession(req, config.github, "host");
  const expiresAt: unknown = req.signedCookies?.[HOST_COOKIE];
  return typeof expiresAt === "string" && /^\d+$/.test(expiresAt) && Number(expiresAt) > Date.now();
}

function isLaunchpadSyncRequest(req: Request): boolean {
  if (req.method === "GET") return req.path === "/people" || req.path === "/teams";
  if (req.method !== "PATCH") return false;
  return /^\/(people\/[\da-f-]+\/github-status|teams\/[\da-f-]+\/launchpad)$/i.test(req.path);
}

export function requireHost(config: Config): RequestHandler {
  return (req, res, next) => {
    res.set("Cache-Control", "no-store");
    if (hasHostSession(req, config)) {
      const origin = req.get("origin");
      if (
        config.github &&
        !["GET", "HEAD", "OPTIONS"].includes(req.method) &&
        origin &&
        origin !== new URL(config.github.callbackUrl).origin
      )
        return next(new AppError(403, "Host actions must come from the scoreboard."));
      return next();
    }
    if (
      config.authMode === "hosted" &&
      isLaunchpadSyncRequest(req) &&
      passcodeMatches(req.get("x-launchpad-sync-token"), config.LAUNCHPAD_SYNC_TOKEN)
    )
      return next();
    next(new AppError(401, "Host sign-in required"));
  };
}
