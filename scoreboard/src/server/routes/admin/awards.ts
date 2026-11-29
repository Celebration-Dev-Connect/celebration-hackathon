// /api/admin/awards and /api/admin/milestones (US1; contracts/http-api.md § Host: scoring).

import { Router } from "express";
import { z } from "zod";
import type { Deps } from "../../app";
import { AppError } from "../../middleware/errors";
import { awardBonus, awardHistory, awardMilestone, undoAward } from "../../services/awards";
import { awardLabel, loadScores } from "../../services/scores";

const awardBody = z.object({ teamId: z.string().uuid(), milestoneId: z.string().min(1) });

export function awardsRouter({ db, theme }: Deps): Router {
  const router = Router();

  router.post("/", async (req, res) => {
    const body = awardBody.safeParse(req.body);
    if (!body.success) throw new AppError(400, "Pick a team and a milestone.");
    const row = await awardMilestone(db, body.data);
    const scored = (await loadScores(db)).result.awards.get(row.id)!;
    res.status(201).json({ id: row.id, order: scored.order, points: scored.points });
  });

  // Fellowship bonuses and corrections (FR-006): no multiplier, reason required.
  router.post("/bonus", async (req, res) => {
    const row = await awardBonus(db, theme, req.body);
    res.status(201).json({ id: row.id, points: row.bonusPoints });
  });

  router.get("/bonus-types", (_req, res) => {
    res.json(theme.theme.bonusTypes);
  });

  router.post("/:id/undo", async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) throw new AppError(400, "Bad award id.");
    await undoAward(db, id);
    res.status(204).end();
  });

  router.get("/", async (req, res) => {
    const teamId = typeof req.query.teamId === "string" ? req.query.teamId : undefined;
    const [history, scores] = await Promise.all([awardHistory(db, teamId), loadScores(db)]);
    const teamName = new Map(scores.teams.map((t) => [t.id, t.name]));
    res.json(
      history.map((a) => {
        const scored = scores.result.awards.get(a.id)!;
        return {
          id: a.id,
          teamId: a.teamId,
          teamName: teamName.get(a.teamId),
          kind: a.kind,
          label: awardLabel(scores, theme, a),
          order: scored.order,
          points: scored.points,
          createdAt: a.createdAt,
          undone: a.undoneAt !== null,
        };
      }),
    );
  });

  return router;
}
