// /api/admin/challenges (US5): presets, post, end, list, and award a completion.

import { Router } from "express";
import type { Deps } from "../../app";
import { awardChallenge } from "../../services/awards";
import { endChallenge, listChallenges, postChallenge } from "../../services/challenges";
import { loadScores } from "../../services/scores";

export function challengesRouter({ db, theme }: Deps): Router {
  const router = Router();

  router.get("/", async (_req, res) => {
    const [rows, scores] = await Promise.all([listChallenges(db), loadScores(db)]);
    res.json({
      presets: theme.theme.challengePresets,
      challenges: rows.map((c) => ({
        ...c,
        endsAt: new Date(c.startedAt.getTime() + c.durationMin * 60_000).toISOString(),
        doneByTeamIds: scores.awards
          .filter((a) => a.challengeId === c.id && a.undoneAt === null)
          .map((a) => a.teamId),
      })),
    });
  });

  router.post("/", async (req, res) => {
    res.status(201).json(await postChallenge(db, theme, req.body));
  });

  router.post("/:id/end", async (req, res) => {
    res.json(await endChallenge(db, req.params.id));
  });

  router.post("/:id/awards", async (req, res) => {
    const row = await awardChallenge(db, { teamId: req.body?.teamId, challengeId: req.params.id });
    const scored = (await loadScores(db)).result.awards.get(row.id)!;
    res.status(201).json({ id: row.id, order: scored.order, points: scored.points });
  });

  return router;
}
