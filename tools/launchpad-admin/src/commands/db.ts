// `db create|reset|drop|size <slug>` and `db check-isolation <a> <b>`: run the db-admin task inside
// the VPC and wait for it (FR-013, FR-016). A team's first deploy normally creates its database
// (db-provisioner, FR-013a); `db create` is the host's way to create one early or repair one.

import { createInterface } from "node:readline/promises";
import type { Command, Context } from "../lib/context.ts";
import { json, must } from "../lib/exec.ts";
import { assertSlug, names } from "../lib/naming.ts";
import { initLandingZone, readLandingZoneOutputs, type LandingZoneOutputs } from "./setup.ts";

const ACTIONS = new Set(["create", "reset", "drop", "size", "check-isolation"]);

let cached: LandingZoneOutputs | undefined;
export async function landingZone(ctx: Context): Promise<LandingZoneOutputs> {
  if (!cached) cached = await readLandingZoneOutputs(ctx, await initLandingZone(ctx));
  return cached;
}

async function confirmSlug(slug: string): Promise<boolean> {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    const typed = await rl.question(
      `This empties ${slug}'s database. Type the team slug to confirm: `,
    );
    return typed.trim() === slug;
  } finally {
    rl.close();
  }
}

export interface DbRunResult {
  exitCode: number;
  output: string;
}

/** Start db-admin with these arguments and wait for it to finish. */
export async function runDbAdmin(ctx: Context, args: string[]): Promise<DbRunResult> {
  const lz = await landingZone(ctx);
  const network = JSON.stringify({
    awsvpcConfiguration: {
      subnets: lz.subnets.split(","),
      securityGroups: [lz.apps_sg_id],
      assignPublicIp: "ENABLED",
    },
  });
  const overrides = JSON.stringify({ containerOverrides: [{ name: "db-admin", command: args }] });
  const runArgs = [
    "ecs",
    "run-task",
    "--cluster",
    lz.cluster,
    "--launch-type",
    "FARGATE",
    "--task-definition",
    lz.db_admin_task_definition,
    "--network-configuration",
    network,
    "--overrides",
    overrides,
    "--started-by",
    "launchpad-admin",
    "--output",
    "json",
  ];
  const started = json<{ tasks: { taskArn: string }[]; failures: unknown[] }>(
    await must(ctx.clis.aws(runArgs), "aws", ["ecs", "run-task"]),
  );
  const taskArn = started?.tasks[0]?.taskArn;
  if (!taskArn) throw new Error(`db-admin didn't start: ${JSON.stringify(started?.failures)}`);

  const waitArgs = ["ecs", "wait", "tasks-stopped", "--cluster", lz.cluster, "--tasks", taskArn];
  await must(ctx.clis.aws(waitArgs), "aws", waitArgs);

  const described = json<{
    tasks: { containers: { exitCode?: number; reason?: string }[]; stoppedReason?: string }[];
  }>(
    await must(
      ctx.clis.aws([
        "ecs",
        "describe-tasks",
        "--cluster",
        lz.cluster,
        "--tasks",
        taskArn,
        "--output",
        "json",
      ]),
      "aws",
      ["ecs", "describe-tasks"],
    ),
  );
  const task = described?.tasks[0];
  const container = task?.containers[0];
  const exitCode = container?.exitCode ?? 1;

  const taskId = taskArn.split("/").at(-1)!;
  const logs = await ctx.clis.aws([
    "logs",
    "get-log-events",
    "--log-group-name",
    lz.db_admin_log_group,
    "--log-stream-name",
    `db-admin/db-admin/${taskId}`,
    "--query",
    "events[].message",
    "--output",
    "text",
  ]);
  const output =
    logs.code === 0 && logs.stdout.trim()
      ? logs.stdout.trim().replaceAll("\t", "\n")
      : (container?.reason ?? task?.stoppedReason ?? "(no output)");
  return { exitCode, output };
}

/** Starters create their tables on startup, so after a reset the app must restart (measured: an
 *  app left running after a reset answers 500 until restarted). */
export async function restartTeamApp(ctx: Context, slug: string): Promise<boolean> {
  const lz = await landingZone(ctx);
  const service = names(ctx.event.prefix, slug).service;
  const args = [
    "ecs",
    "update-service",
    "--cluster",
    lz.cluster,
    "--service",
    service,
    "--force-new-deployment",
  ];
  const result = await ctx.clis.aws([...args, "--output", "json"]);
  if (result.code !== 0) return false; // the team hasn't deployed yet: nothing to restart
  await must(
    ctx.clis.aws([
      "ecs",
      "wait",
      "services-stable",
      "--cluster",
      lz.cluster,
      "--services",
      service,
    ]),
    "aws",
    ["ecs", "wait", "services-stable"],
  );
  return true;
}

export const db: Command = {
  name: "db",
  usage: "db create|reset|drop|size <slug> | db check-isolation <a> <b>",
  summary: "Manage team databases",
  async run(ctx, args) {
    const [action, a, b] = args;
    if (!action || !ACTIONS.has(action)) {
      ctx.out.fail(`Usage: ${this.usage}`);
      return;
    }
    const slugs = action === "check-isolation" ? [a, b] : [a];
    for (const s of slugs) assertSlug(s ?? "", { allowTest: true });

    if (action === "reset" && !args.includes("--yes") && !(await confirmSlug(a!))) {
      ctx.out.skip("reset cancelled (the slug didn't match)");
      return;
    }

    const { exitCode, output } = await runDbAdmin(ctx, [action, ...(slugs as string[])]);
    for (const line of output.split("\n")) ctx.out.info(line);
    if (exitCode !== 0) {
      ctx.out.fail(`db ${action} ${slugs.join(" ")} failed (exit ${exitCode})`);
      return;
    }
    ctx.out.ok(`db ${action} ${slugs.join(" ")} finished`);
    if (action === "reset") {
      if (await restartTeamApp(ctx, a!))
        ctx.out.ok(`${a}'s app restarted so it recreates its tables`);
      else ctx.out.skip(`${a} has no running app to restart`);
    }
  },
};
