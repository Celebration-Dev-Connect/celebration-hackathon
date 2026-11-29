// /api/admin/export, /import, /reset (US8; contracts/http-api.md).

import { Router } from "express";
import type { Deps } from "../../app";
import { exportData, importData, resetData } from "../../services/data";

export function dataRouter({ db, theme }: Deps): Router {
  const router = Router();

  router.get("/export", async (_req, res) => {
    const data = await exportData(db);
    const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-");
    res.set(
      "content-disposition",
      `attachment; filename="scoreboard-${theme.theme.id}-${stamp}.json"`,
    );
    res.json(data);
  });

  router.post("/import", async (req, res) => {
    res.json(await importData(db, req.body));
  });

  router.post("/reset", async (req, res) => {
    await resetData(db, req.body);
    res.status(204).end();
  });

  return router;
}
