// /api/admin/awards and /api/admin/milestones (US1; contracts/http-api.md § Host: scoring).

import { Router } from "express";
import { z } from "zod";
import type { Deps } from "../../app";
import { AppError } from "../../middleware/errors";
import { awardHistory, awardMilestone, undoAward } from "../../services/awards";
import { awardLabel, loadScores, openFirsts } from "../../services/scores";
import { display } from "../../theme/load";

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

export function milestonesRouter({ db, theme }: Deps): Router {
  const router = Router();

  // The Score screen's picker: themed names grouped by category, with hints and open-firsts.
  router.get("/", async (_req, res) => {
    const scores = await loadScores(db);
    const open = new Map(openFirsts(scores, theme).map((o) => [o.milestoneId, o]));
    const doneBy = new Map<string, string[]>();
    for (const a of scores.awards) {
      if (a.kind === "milestone" && a.undoneAt === null) {
        doneBy.set(a.milestoneId!, [...(doneBy.get(a.milestoneId!) ?? []), a.teamId]);
      }
    }
    res.json(
      scores.milestones.map((m) => ({
        id: m.id,
        label: display(theme.theme, "milestone", m.id, m.name),
        neutralName: m.name,
        categoryId: m.categoryId,
        categoryLabel: display(theme.theme, "category", m.categoryId, m.categoryId),
        basePoints: m.basePoints,
        hint: m.hint,
        level: m.level,
        visible: m.visible,
        firstOpen: open.get(m.id)?.firstOpen ?? false,
        secondOpen: open.has(m.id),
        doneByTeamIds: doneBy.get(m.id) ?? [],
      })),
    );
  });

  return router;
}
