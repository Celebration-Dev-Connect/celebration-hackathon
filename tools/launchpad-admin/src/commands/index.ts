// Registry of built commands. Each task adds its command here.

import type { Command } from "../lib/context.ts";
import { setup } from "./setup.ts";

export const commands: Command[] = [setup];
