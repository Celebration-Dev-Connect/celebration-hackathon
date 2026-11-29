// Host sign-in and sign-out (contracts/http-api.md § Host: session).

import { Router } from "express";
import { z } from "zod";
import type { Deps } from "../app";
import { AppError } from "../middleware/errors";
import { HOST_COOKIE, hostCookieOptions, passcodeMatches } from "../middleware/hostAuth";
import { rateLimit } from "../middleware/rateLimit";

const signIn = z.object({ passcode: z.string() });

export function hostRouter({ config }: Deps): Router {
  const router = Router();
  const secure = config.NODE_ENV === "production";

  router.post("/session", rateLimit({ limit: 10, windowMs: 60_000 }), (req, res) => {
    const { passcode } = signIn.parse(req.body);
    if (!passcodeMatches(passcode, config.SCOREBOARD_PASSCODE)) {
      throw new AppError(401, "That passcode isn't right.");
    }
    res.cookie(HOST_COOKIE, "host", hostCookieOptions(secure)).status(204).end();
  });

  router.get("/session", (req, res) => {
    res.json({ signedIn: req.signedCookies?.[HOST_COOKIE] === "host" });
  });

  router.delete("/session", (_req, res) => {
    res.clearCookie(HOST_COOKIE, { path: "/" }).status(204).end();
  });

  return router;
}
