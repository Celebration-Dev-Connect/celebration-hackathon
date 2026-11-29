// /api/admin/settings and /api/admin/projector (FR-004, FR-010, FR-019).

import { Router } from "express";
import { z } from "zod";
import type { Deps } from "../../app";
import { sendProjectorCommand } from "../../services/projector";
import { getSettings, updateSettings } from "../../services/settings";

const commandBody = z.object({
  action: z.enum(["skip", "replay"]),
  awardId: z.number().int().positive().optional(),
});

function view(s: Awaited<ReturnType<typeof getSettings>>) {
  return {
    muted: s.muted,
    reducedMotion: s.reducedMotion,
    scoringOpen: s.scoringOpen,
    scoringClosesAt: s.scoringClosesAt?.toISOString() ?? null,
    multipliers: { first: s.multiplierFirst, second: s.multiplierSecond, rest: s.multiplierRest },
    lastExportAt: s.lastExportAt?.toISOString() ?? null,
  };
}

export function settingsRouter({ db }: Deps): Router {
  const router = Router();
  router.get("/", async (_req, res) => {
    res.json(view(await getSettings(db)));
  });
  router.patch("/", async (req, res) => {
    res.json(view(await updateSettings(db, req.body)));
  });
  return router;
}

export function projectorRouter({ db }: Deps): Router {
  const router = Router();
  router.post("/", async (req, res) => {
    const { action, awardId } = commandBody.parse(req.body);
    await sendProjectorCommand(db, action, awardId);
    res.status(204).end();
  });
  return router;
}
