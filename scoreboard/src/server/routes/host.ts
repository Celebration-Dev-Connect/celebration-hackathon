// Host sign-in and sign-out (contracts/http-api.md § Host: session).

import { Router } from "express";
import { z } from "zod";
import type { Deps } from "../app";
import { AppError } from "../middleware/errors";
import { clearGitHubHostSession } from "../middleware/githubSession";
import {
  HOST_COOKIE,
  HOST_SESSION_MS,
  hasHostSession,
  hostCookieOptions,
  passcodeMatches,
} from "../middleware/hostAuth";
import { rateLimit } from "../middleware/rateLimit";

const signIn = z.object({ passcode: z.string() });

export function hostRouter({ config }: Deps): Router {
  const router = Router();
  router.use((_req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
  });

  router.post("/session", rateLimit({ limit: 10, windowMs: 60_000 }), (req, res) => {
    if (config.authMode !== "offline") throw new AppError(403, "Sign in with GitHub.");
    const { passcode } = signIn.parse(req.body);
    if (!passcodeMatches(passcode, config.SCOREBOARD_PASSCODE)) {
      throw new AppError(401, "That passcode isn't right.");
    }
    res
      .cookie(HOST_COOKIE, String(Date.now() + HOST_SESSION_MS), hostCookieOptions(req.secure))
      .status(204)
      .end();
  });

  router.get("/session", (req, res) => {
    res.json({
      signedIn: hasHostSession(req, config),
      authMode: config.authMode,
      githubAvailable: Boolean(config.github),
    });
  });

  router.delete("/session", (_req, res) => {
    clearGitHubHostSession(res);
    res.clearCookie(HOST_COOKIE, { path: "/" }).status(204).end();
  });

  return router;
}
