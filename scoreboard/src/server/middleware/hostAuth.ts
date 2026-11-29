// One shared host passcode, no accounts (FR-024, Constitution II). Hosts sign in once on their
// phone (signed cookie); launchpad-admin sends X-Host-Passcode instead (FR-001a).

import { timingSafeEqual } from "node:crypto";
import type { CookieOptions, RequestHandler } from "express";
import { AppError } from "./errors";

export const HOST_COOKIE = "host";
export const HOST_SESSION_MS = 24 * 60 * 60 * 1000;

export function passcodeMatches(given: unknown, expected: string): boolean {
  if (typeof given !== "string") return false;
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

export function requireHost(passcode: string): RequestHandler {
  return (req, _res, next) => {
    if (req.signedCookies?.[HOST_COOKIE] === "host") return next();
    if (passcodeMatches(req.get("x-host-passcode"), passcode)) return next();
    next(new AppError(401, "Host sign-in required"));
  };
}
