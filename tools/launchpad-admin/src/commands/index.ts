// Registry of built commands. Each task adds its command here.

import type { Command } from "../lib/context.ts";
import { createRepos } from "./create-repos.ts";
import { db } from "./db.ts";
import { deployScoreboard } from "./deploy-scoreboard.ts";
import { invite } from "./invite.ts";
import { publishTemplate } from "./publish-template.ts";
import { setup } from "./setup.ts";
import { smokeTest } from "./smoke-test.ts";
import { status } from "./status.ts";
import { teardown } from "./teardown.ts";

export const commands: Command[] = [
  setup,
  publishTemplate,
  invite,
  createRepos,
  db,
  status,
  smokeTest,
  teardown,
  deployScoreboard,
];
