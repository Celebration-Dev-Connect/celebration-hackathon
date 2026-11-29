// `status [--sync-urls] [--sizes]`: every team app at a glance (FR-008). Works without the
// scoreboard; --sync-urls also writes each live URL to the scoreboard as the team's appUrl (FR-005a).

import type { Command, Context } from "../lib/context.ts";
import { json } from "../lib/exec.ts";
import { eventNames, names, slugFromRepo } from "../lib/naming.ts";
import { runDbAdmin } from "./db.ts";

export interface TeamStatus {
  slug: string;
  url?: string;
  health: string;
  held: boolean;
  lastDeploy: string;
  dbSize?: string;
}

async function teamSlugs(ctx: Context): Promise<string[]> {
  const ev = eventNames(ctx.event.prefix);
  const listed = json<{ serviceArns: string[] }>(
    await ctx.clis.aws(["ecs", "list-services", "--cluster", ev.cluster, "--output", "json"]),
  );
  return (listed?.serviceArns ?? [])
    .map((arn) => slugFromRepo(ctx.event.prefix, arn.split("/").at(-1)!))
    .filter((s): s is string => !!s && s !== "scoreboard")
    .sort();
}

async function serviceUrl(ctx: Context, slug: string): Promise<string | undefined> {
  const account = json<{ Account: string }>(
    await ctx.clis.aws(["sts", "get-caller-identity", "--output", "json"]),
  );
  const ev = eventNames(ctx.event.prefix);
  const arn = `arn:aws:ecs:${ctx.event.region}:${account?.Account}:service/${ev.cluster}/${names(ctx.event.prefix, slug).service}`;
  const result = await ctx.clis.aws([
    "ecs",
    "describe-express-gateway-service",
    "--service-arn",
    arn,
    "--query",
    "service.activeConfigurations[0].ingressPaths[0].endpoint",
    "--output",
    "text",
  ]);
  const url = result.stdout.trim();
  if (result.code !== 0 || !url || url === "None") return undefined;
  return (url.startsWith("http") ? url : `https://${url}`).replace(/\/?$/, "/");
}

async function health(url: string | undefined): Promise<string> {
  if (!url) return "not deployed";
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
    return res.ok ? "✓ up" : `✗ ${res.status}`;
  } catch {
    return "✗ no answer";
  }
}

async function lastDeploy(ctx: Context, slug: string): Promise<string> {
  const repo = `${ctx.event.org}/${names(ctx.event.prefix, slug).repo}`;
  const result = await ctx.clis.gh([
    "run",
    "list",
    "-R",
    repo,
    "--workflow",
    "deploy.yml",
    "--limit",
    "1",
    "--json",
    "createdAt,conclusion,status",
    "--jq",
    '.[0] | "\\(.createdAt[5:16]) \\(.conclusion // .status)"',
  ]);
  return result.code === 0 && result.stdout.trim() ? result.stdout.trim().replace("T", " ") : "–";
}

async function held(ctx: Context, slug: string): Promise<boolean> {
  const result = await ctx.clis.aws([
    "ssm",
    "get-parameter",
    "--name",
    names(ctx.event.prefix, slug).heldParam,
    "--query",
    "Parameter.Value",
    "--output",
    "text",
  ]);
  return result.code === 0 && result.stdout.trim() === "true";
}

function formatBytes(bytes: number): string {
  return bytes < 1024 * 1024
    ? `${Math.round(bytes / 1024)} KB`
    : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export async function collectStatus(ctx: Context, sizes: boolean): Promise<TeamStatus[]> {
  const rows: TeamStatus[] = [];
  for (const slug of await teamSlugs(ctx)) {
    const url = await serviceUrl(ctx, slug);
    const row: TeamStatus = {
      slug,
      url,
      health: await health(url),
      held: await held(ctx, slug),
      lastDeploy: await lastDeploy(ctx, slug),
    };
    if (sizes) {
      const { exitCode, output } = await runDbAdmin(ctx, ["size", slug]);
      const bytes =
        exitCode === 0
          ? (JSON.parse(output.split("\n").at(-1)!) as { bytes: number }).bytes
          : undefined;
      row.dbSize = bytes === undefined ? "?" : formatBytes(bytes);
    }
    rows.push(row);
  }
  return rows;
}

export const status: Command = {
  name: "status",
  usage: "status [--sync-urls] [--sizes]",
  summary: "Show every team's repo, deploy, URL, and health",
  async run(ctx, args) {
    const rows = await collectStatus(ctx, args.includes("--sizes"));
    if (rows.length === 0) {
      ctx.out.skip("No team apps deployed yet.");
      return;
    }
    const header = [
      "team",
      "health",
      "held",
      "last deploy",
      ...(args.includes("--sizes") ? ["database"] : []),
      "url",
    ];
    const table = rows.map((r) => [
      r.slug,
      r.health,
      r.held ? "HELD" : "",
      r.lastDeploy,
      ...(r.dbSize !== undefined ? [r.dbSize] : []),
      r.url ?? "",
    ]);
    const widths = header.map((h, i) => Math.max(h.length, ...table.map((row) => row[i]!.length)));
    const line = (cells: string[]) => cells.map((c, i) => c.padEnd(widths[i]!)).join("  ");
    ctx.out.info(line(header));
    for (const row of table) ctx.out.info(line(row));

    if (args.includes("--sync-urls")) {
      const teams = await ctx.scoreboard().teams();
      for (const r of rows) {
        const team = teams.find((t) => t.slug === r.slug);
        if (!team || !r.url || team.appUrl === r.url) continue;
        await ctx.scoreboard().setTeamLaunchpad(team.id, { appUrl: r.url });
        ctx.out.ok(`${r.slug}: app URL saved to the scoreboard`);
      }
    }
  },
};
