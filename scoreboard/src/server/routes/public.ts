// Public routes: projector, attendee phones, AI agents. No passcode (FR-024).

import { Router } from "express";
import type { Deps } from "../app";
import { currentRevision } from "../services/revision";
import { projectorFeed } from "../services/projector";
import { buildState } from "../services/state";

export function publicRouter({ db, theme }: Deps): Router {
  const router = Router();

  // Every screen polls this. Unchanged revision → a tiny response (research R2).
  router.get("/state", async (req, res) => {
    res.set("cache-control", "no-store");
    const known = Number(req.query.rev);
    const rev = await currentRevision(db);
    if (Number.isFinite(known) && known === rev) {
      res.json({ unchanged: true, rev });
      return;
    }
    res.json(await buildState(db, theme));
  });

  // The server's clock, so every countdown agrees whatever the device clock says.
  router.get("/time", (_req, res) => {
    res.set("cache-control", "no-store");
    res.json({ now: Date.now() });
  });

  // The projector's celebration feed (FR-017–020, research R4).
  router.get("/projector/events", async (req, res) => {
    res.set("cache-control", "no-store");
    const after = Number(req.query.after);
    res.json(await projectorFeed(db, theme, Number.isFinite(after) ? after : 0));
  });

  return router;
}
