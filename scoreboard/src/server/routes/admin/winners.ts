// /api/admin/winners and /api/admin/ceremony (US7; contracts/http-api.md).

import { Router } from "express";
import { z } from "zod";
import type { Deps } from "../../app";
import {
  drawWinner,
  hostCeremony,
  revealNow,
  setWinner,
  stepCeremony,
  unreveal,
} from "../../services/winners";

const ceremonyBody = z.object({ action: z.enum(["start", "next", "back", "reset"]) });

export function winnersRouter({ db, theme }: Deps): Router {
  const router = Router();
  router.get("/", async (_req, res) => {
    res.json(await hostCeremony(db, theme));
  });
  router.put("/:categoryId", async (req, res) => {
    res.json(await setWinner(db, theme, req.params.categoryId, req.body));
  });
  router.post("/:categoryId/draw", async (req, res) => {
    res.json(await drawWinner(db, theme, req.params.categoryId));
  });
  router.post("/:categoryId/reveal", async (req, res) => {
    res.json(await revealNow(db, theme, req.params.categoryId));
  });
  router.post("/:categoryId/unreveal", async (req, res) => {
    await unreveal(db, req.params.categoryId);
    res.status(204).end();
  });
  return router;
}

export function ceremonyRouter({ db, theme }: Deps): Router {
  const router = Router();
  router.post("/", async (req, res) => {
    const { action } = ceremonyBody.parse(req.body);
    res.json(await stepCeremony(db, theme, action));
  });
  return router;
}
