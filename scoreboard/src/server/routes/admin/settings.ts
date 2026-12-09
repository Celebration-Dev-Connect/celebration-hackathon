// /api/admin/settings and /api/admin/projector (FR-004, FR-010, FR-019).

import { Router } from "express";
import { z } from "zod";
import type { Deps } from "../../app";
import { sendProjectorCommand } from "../../services/projector";
import { getSettings, updateSettings } from "../../services/settings";
import { soundKeySchema } from "../../theme/schema";

const commandBody = z.union([
  z.object({ action: z.literal("skip") }),
  z.object({ action: z.literal("replay"), awardId: z.number().int().positive() }),
  z.object({
    action: z.literal("announce"),
    presetId: z.string().regex(/^[a-z0-9-]+$/),
  }),
  z.object({
    action: z.literal("announce"),
    title: z.string().trim().min(1).max(80),
    subtitle: z.string().trim().max(160).optional(),
    emoji: z.string().trim().min(1).max(8).optional(),
    sound: soundKeySchema.optional(),
  }),
]);

function view(s: Awaited<ReturnType<typeof getSettings>>) {
  return {
    muted: s.muted,
    villageLights: s.villageLights,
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

export function projectorRouter({ db, theme }: Deps): Router {
  const router = Router();
  router.post("/", async (req, res) => {
    const body = commandBody.parse(req.body);
    await sendProjectorCommand(db, theme, body);
    res.status(204).end();
  });
  return router;
}
