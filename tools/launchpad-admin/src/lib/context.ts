// What every command receives. Tests build their own with mocked CLIs and a fake scoreboard.

import { createClis, type Clis } from "./exec.ts";
import { loadEvent, type EventSettings } from "./event.ts";
import { createReporter, type Reporter } from "./output.ts";
import { createScoreboardClient, type ScoreboardClient } from "./scoreboard.ts";

export interface Context {
  event: EventSettings;
  clis: Clis;
  out: Reporter;
  /** Created on first use, so commands that don't need the scoreboard don't need the passcode. */
  scoreboard(): ScoreboardClient;
  repoRoot: string;
}

export function createContext(repoRoot: string, overrides: Partial<Context> = {}): Context {
  const event = overrides.event ?? loadEvent();
  let client: ScoreboardClient | undefined;
  return {
    event,
    clis: overrides.clis ?? createClis(undefined, event.region),
    out: overrides.out ?? createReporter(),
    scoreboard:
      overrides.scoreboard ?? (() => (client ??= createScoreboardClient(event.scoreboardUrl))),
    repoRoot,
  };
}

export interface Command {
  name: string;
  usage: string;
  summary: string;
  run(ctx: Context, args: string[]): Promise<void>;
}
