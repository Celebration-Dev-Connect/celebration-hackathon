// Host-only routes under /api/admin (behind requireHost). Each story adds its router here.

import { Router } from "express";
import type { Deps } from "../../app";

export function adminRouter(_deps: Deps): Router {
  return Router();
}
