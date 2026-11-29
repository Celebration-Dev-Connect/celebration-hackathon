// Host-only routes under /api/admin (behind requireHost). Each story adds its router here.

import { Router } from "express";
import type { Deps } from "../../app";
import { awardsRouter } from "./awards";
import { milestonesRouter } from "./milestones";
import { peopleRouter } from "./people";
import { teamsRouter } from "./teams";

export function adminRouter(deps: Deps): Router {
  const router = Router();
  router.use("/people", peopleRouter(deps));
  router.use("/teams", teamsRouter(deps));
  router.use("/awards", awardsRouter(deps));
  router.use("/milestones", milestonesRouter(deps));
  return router;
}
