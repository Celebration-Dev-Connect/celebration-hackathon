#!/usr/bin/env -S npx tsx
// launchpad-admin: the organizer CLI (contracts/admin-cli.md). Run `npm run admin -- <command>`.

import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createContext, type Command } from "./lib/context.ts";
import { exitCodeFor } from "./lib/output.ts";
import { commands } from "./commands/index.ts";

const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");

/** Every command in the contract, so help shows the whole tool even before each is built. */
const PLANNED: Array<Pick<Command, "name" | "usage" | "summary">> = [
  {
    name: "setup",
    usage: "setup",
    summary: "Apply the landing zone and set org Actions variables",
  },
  {
    name: "publish-template",
    usage: "publish-template",
    summary: "Publish launchpad/template/ as the template repo",
  },
  { name: "invite", usage: "invite", summary: "Send GitHub org invites to scoreboard people" },
  {
    name: "create-repos",
    usage: "create-repos [--team <slug>]",
    summary: "Create team repos from the scoreboard's teams",
  },
  {
    name: "db",
    usage: "db create|reset|drop|size <slug> | db check-isolation <a> <b>",
    summary: "Manage team databases",
  },
  {
    name: "status",
    usage: "status [--sync-urls]",
    summary: "Show every team's repo, deploy, URL, and health",
  },
  {
    name: "smoke-test",
    usage: "smoke-test [--keep] [--byo]",
    summary: "Real-path test with a throwaway team",
  },
  {
    name: "teardown",
    usage: "teardown --confirm <prefix>",
    summary: "Delete every Launchpad AWS resource (never GitHub)",
  },
];

function help(): string {
  const built = new Set(commands.map((c) => c.name));
  const lines = PLANNED.map((c) => {
    const mark = built.has(c.name) ? " " : "*";
    return `  ${mark} ${c.usage.padEnd(62)} ${c.summary}`;
  });
  return [
    "launchpad-admin: organizer CLI for the AWS Launchpad",
    "",
    "Usage: npm run admin -- <command> [options]",
    "",
    ...lines,
    "",
    "  * not built yet",
  ].join("\n");
}

async function main(argv: string[]): Promise<number> {
  const [name, ...args] = argv;
  if (!name || name === "help" || name === "--help" || name === "-h") {
    console.log(help());
    return 0;
  }
  const command = commands.find((c) => c.name === name);
  if (!command) {
    const planned = PLANNED.some((c) => c.name === name);
    console.error(planned ? `✗ "${name}" isn't built yet.` : `✗ Unknown command "${name}".`);
    console.error("→ Run `npm run admin -- help` to see the commands.");
    return 1;
  }
  const ctx = createContext(REPO_ROOT);
  try {
    await command.run(ctx, args);
  } catch (error) {
    ctx.out.fail(error instanceof Error ? error.message : String(error));
  }
  return exitCodeFor(ctx.out);
}

process.exitCode = await main(process.argv.slice(2));
