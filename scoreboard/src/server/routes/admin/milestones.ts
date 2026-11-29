// /api/admin/milestones: the Score screen's picker, host edits, and reload from the theme
// (FR-003, FR-013b).

import { Router } from "express";
import type { Deps } from "../../app";
import { editMilestone, reloadFromTheme } from "../../services/catalog";
import { loadScores, openFirsts } from "../../services/scores";
import { display } from "../../theme/load";

export function milestonesRouter({ db, theme }: Deps): Router {
  const router = Router();

  // Themed names grouped by category, with hints and open-firsts.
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
        label: m.edited ? m.name : display(theme.theme, "milestone", m.id, m.name),
        neutralName: m.name,
        categoryId: m.categoryId,
        categoryLabel: display(theme.theme, "category", m.categoryId, m.categoryId),
        basePoints: m.basePoints,
        hint: m.hint,
        level: m.level,
        visible: m.visible,
        edited: m.edited,
        firstOpen: open.get(m.id)?.firstOpen ?? false,
        secondOpen: open.has(m.id),
        doneByTeamIds: doneBy.get(m.id) ?? [],
      })),
    );
  });

  router.patch("/:id", async (req, res) => {
    res.json(await editMilestone(db, req.params.id, req.body));
  });

  router.post("/reload-from-theme", async (req, res) => {
    res.json(await reloadFromTheme(db, theme.catalog, req.body ?? {}));
  });

  return router;
}
