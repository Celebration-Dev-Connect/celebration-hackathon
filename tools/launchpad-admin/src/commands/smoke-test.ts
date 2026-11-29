// `smoke-test [--keep]`: the real team path with throwaway test teams (FR-017, SC-007).
// For each starter: repo from template → db create → init → deploy → URL 200 → save a record →
// redeploy → same URL and record still there. Then cross-team isolation and an event-tag audit.
// Cleans up only its own `<prefix>-test-*` resources, on pass or fail, unless --keep.

import { execFile } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Command, Context } from "../lib/context.ts";
import { json, must } from "../lib/exec.ts";
import { eventNames, names } from "../lib/naming.ts";
import { runDbAdmin } from "./db.ts";

const STARTERS = ["node", "python"] as const;
const GIT_ENV = {
  ...process.env,
  GIT_AUTHOR_NAME: "Launchpad smoke test",
  GIT_AUTHOR_EMAIL: "noreply@anthropic.com",
  GIT_COMMITTER_NAME: "Launchpad smoke test",
  GIT_COMMITTER_EMAIL: "noreply@anthropic.com",
};

export function testSlug(random = Math.random): string {
  const chars = "abcdefghijklmnopqrstuvwxyz0123456789";
  let id = "";
  for (let i = 0; i < 6; i++) id += chars[Math.floor(random() * chars.length)];
  return `test-${id}`;
}

interface TestTeam {
  starter: (typeof STARTERS)[number];
  slug: string;
  repo: string;
  dir?: string;
  url?: string;
}

class StepFailed extends Error {}

async function step<T>(ctx: Context, label: string, fn: () => Promise<T>): Promise<T> {
  const started = Date.now();
  try {
    const result = await fn();
    ctx.out.ok(`${label} (${Math.round((Date.now() - started) / 1000)}s)`);
    return result;
  } catch (error) {
    ctx.out.fail(`${label}: ${error instanceof Error ? error.message : error}`);
    throw new StepFailed(label);
  }
}

/** Run a command without blocking, so both test teams can run at the same time. */
function sh(cwd: string, cmd: string, args: string[]): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = execFile(
      cmd,
      args,
      { cwd, env: GIT_ENV, maxBuffer: 16 * 1024 * 1024 },
      (error, stdout, stderr) => {
        if (error)
          reject(new Error(`${cmd} ${args.join(" ")}: ${(stderr || stdout).trim().slice(-800)}`));
        else resolve(stdout);
      },
    );
    child.stdin?.end();
  });
}

async function deploy(team: TestTeam): Promise<string> {
  const out = await sh(team.dir!, "sh", ["./launchpad", "deploy"]);
  const url = out.match(/https:\/\/\S+/)?.[0];
  if (!url) throw new Error(`deploy printed no URL:\n${out}`);
  return url;
}

async function waitFor200(url: string): Promise<void> {
  for (let i = 0; i < 24; i++) {
    const res = await fetch(url, { signal: AbortSignal.timeout(10_000) }).catch(() => undefined);
    if (res?.ok) return;
    await new Promise((r) => setTimeout(r, 5000));
  }
  throw new Error(`${url} never answered 200`);
}

async function runTeam(ctx: Context, team: TestTeam, workDir: string): Promise<void> {
  const { org, templateRepo } = ctx.event;
  const label = `[${team.starter}]`;

  await step(ctx, `${label} create repo ${team.repo} from the template`, async () => {
    await must(
      ctx.clis.gh([
        "repo",
        "create",
        `${org}/${team.repo}`,
        "--template",
        `${org}/${templateRepo}`,
        "--public",
        "--description",
        "Launchpad smoke test (deleted automatically)",
      ]),
      "gh",
      ["repo", "create"],
    );
    for (let i = 0; i < 30; i++) {
      if (
        (await ctx.clis.gh(["api", `repos/${org}/${team.repo}/contents/launchpad`, "--silent"]))
          .code === 0
      )
        return;
      await new Promise((r) => setTimeout(r, 2000));
    }
    throw new Error("template contents never appeared");
  });

  await step(ctx, `${label} create the team database`, async () => {
    const { exitCode, output } = await runDbAdmin(ctx, ["create", team.slug]);
    if (exitCode !== 0) throw new Error(output);
  });

  await step(ctx, `${label} ./launchpad init ${team.starter} and push`, async () => {
    team.dir = join(workDir, team.slug);
    await sh(workDir, "gh", ["repo", "clone", `${org}/${team.repo}`, team.dir, "--", "--quiet"]);
    await sh(team.dir, "sh", ["./launchpad", "init", team.starter]);
    await sh(team.dir, "git", ["push", "--quiet", "origin", "main"]);
  });

  team.url = await step(ctx, `${label} ./launchpad deploy (first deploy)`, async () => {
    const url = await deploy(team);
    await waitFor200(url);
    return url;
  });

  await step(ctx, `${label} save a record`, async () => {
    const res = await fetch(new URL("entries", team.url), {
      method: "POST",
      body: new URLSearchParams({ name: "Smoke test", message: `saved-${team.slug}` }),
      redirect: "manual",
    });
    if (res.status !== 303) throw new Error(`POST /entries answered ${res.status}`);
  });

  await step(ctx, `${label} redeploy a change`, async () => {
    writeFileSync(join(team.dir!, ".smoke-test"), new Date().toISOString());
    await sh(team.dir!, "git", ["add", "-A"]);
    await sh(team.dir!, "git", ["commit", "--quiet", "-m", "chore: smoke-test redeploy"]);
    await sh(team.dir!, "git", ["push", "--quiet", "origin", "main"]);
    const url = await deploy(team);
    if (url !== team.url) throw new Error(`URL changed on redeploy: ${team.url} → ${url}`);
    await waitFor200(url);
  });

  await step(ctx, `${label} same URL and the record survived the redeploy`, async () => {
    const res = await fetch(new URL("api/entries", team.url));
    const entries = (await res.json()) as { message: string }[];
    if (!entries.some((e) => e.message === `saved-${team.slug}`)) {
      throw new Error(`record missing after redeploy: ${JSON.stringify(entries)}`);
    }
  });
}

/** Every resource the run created must carry the event tag (data-model.md validation rule). */
async function auditTags(ctx: Context, teams: TestTeam[]): Promise<void> {
  const { prefix, region, eventTag } = ctx.event;
  const account = json<{ Account: string }>(
    await ctx.clis.aws(["sts", "get-caller-identity", "--output", "json"]),
  )!.Account;
  const ev = eventNames(prefix);
  const missing: string[] = [];
  for (const team of teams) {
    const n = names(prefix, team.slug);
    const arns = [
      `arn:aws:ecs:${region}:${account}:service/${ev.cluster}/${n.service}`,
      `arn:aws:ecr:${region}:${account}:repository/${n.ecrRepo}`,
      `arn:aws:logs:${region}:${account}:log-group:${n.logGroup}`,
    ];
    const secret = json<{ ARN: string }>(
      await ctx.clis.aws([
        "secretsmanager",
        "describe-secret",
        "--secret-id",
        n.databaseSecret,
        "--output",
        "json",
      ]),
    );
    if (secret?.ARN) arns.push(secret.ARN);
    const tagged = json<{
      ResourceTagMappingList: { ResourceARN: string; Tags: { Key: string; Value: string }[] }[];
    }>(
      await ctx.clis.aws([
        "resourcegroupstaggingapi",
        "get-resources",
        "--resource-arn-list",
        ...arns,
        "--output",
        "json",
      ]),
    );
    const ok = new Set(
      (tagged?.ResourceTagMappingList ?? [])
        .filter((m) => m.Tags.some((t) => t.Key === eventTag.key && t.Value === eventTag.value))
        .map((m) => m.ResourceARN.replace(/:\*$/, "")),
    );
    for (const arn of arns) if (!ok.has(arn)) missing.push(arn);
  }
  if (missing.length) throw new Error(`missing the event tag:\n    ${missing.join("\n    ")}`);
}

export async function cleanUp(ctx: Context, teams: TestTeam[]): Promise<void> {
  const { prefix, org } = ctx.event;
  const ev = eventNames(prefix);
  const aws = (args: string[]) => ctx.clis.aws([...args, "--output", "json"]);
  const account = json<{ Account: string }>(await aws(["sts", "get-caller-identity"]))?.Account;

  // Teams are cleaned up in parallel; each one's steps run in order.
  await Promise.all(
    teams.map(async (team) => {
      const n = names(prefix, team.slug);
      const arn = `arn:aws:ecs:${ctx.event.region}:${account}:service/${ev.cluster}/${n.service}`;
      if ((await aws(["ecs", "delete-express-gateway-service", "--service-arn", arn])).code === 0) {
        await aws([
          "ecs",
          "wait",
          "services-inactive",
          "--cluster",
          ev.cluster,
          "--services",
          n.service,
        ]);
      }
      await aws(["ecr", "delete-repository", "--repository-name", n.ecrRepo, "--force"]);
      await aws(["logs", "delete-log-group", "--log-group-name", n.logGroup]);
      await aws(["ssm", "delete-parameter", "--name", n.lastImageParam]);
      await runDbAdmin(ctx, ["drop", team.slug]);
      const deleted = await ctx.clis.gh(["repo", "delete", `${org}/${team.repo}`, "--yes"]);
      if (deleted.code !== 0 && /delete_repo/.test(deleted.stderr)) {
        ctx.out.fail(
          `couldn't delete ${team.repo}: run \`gh auth refresh -h github.com -s delete_repo\`, then delete it`,
        );
      }
      if (team.dir) rmSync(team.dir, { recursive: true, force: true });
    }),
  );

  // Nothing named <prefix>-test-* may remain.
  const listed = json<{ serviceArns: string[] }>(
    await aws(["ecs", "list-services", "--cluster", ev.cluster]),
  );
  const left = (listed?.serviceArns ?? []).filter((a) =>
    teams.some((t) => a.endsWith(`/${names(prefix, t.slug).service}`)),
  );
  if (left.length) ctx.out.fail(`test services still listed: ${left.join(", ")}`);
  else ctx.out.ok("cleaned up every test resource");
}

export const smokeTest: Command = {
  name: "smoke-test",
  usage: "smoke-test [--keep]",
  summary: "Real-path test with a throwaway team",
  async run(ctx, args) {
    const started = Date.now();
    let testedAt = 0;
    const workDir = mkdtempSync(join(tmpdir(), "launchpad-smoke-"));
    const teams: TestTeam[] = STARTERS.map((starter) => {
      const slug = testSlug();
      return { starter, slug, repo: names(ctx.event.prefix, slug).repo };
    });

    try {
      // Both starters in parallel: the run takes as long as one team, not two.
      const results = await Promise.allSettled(teams.map((team) => runTeam(ctx, team, workDir)));
      const failed = results.find((r) => r.status === "rejected");
      if (failed) throw (failed as PromiseRejectedResult).reason;
      await step(ctx, "teams can't open each other's databases", async () => {
        const { exitCode, output } = await runDbAdmin(ctx, [
          "check-isolation",
          teams[0]!.slug,
          teams[1]!.slug,
        ]);
        if (exitCode !== 0) throw new Error(output);
      });
      await step(ctx, "everything created carries the event tag", () => auditTags(ctx, teams));
      testedAt = Date.now();
    } catch (error) {
      if (!(error instanceof StepFailed))
        ctx.out.fail(error instanceof Error ? error.message : String(error));
    } finally {
      if (args.includes("--keep")) {
        ctx.out.skip(`kept test teams: ${teams.map((t) => t.slug).join(", ")}`);
      } else {
        await cleanUp(ctx, teams);
      }
      rmSync(workDir, { recursive: true, force: true });
      const min = (ms: number) => (ms / 60000).toFixed(1);
      if (testedAt)
        ctx.out.info(`test path took ${min(testedAt - started)} minutes (target: under 15)`);
      ctx.out.info(`whole run including cleanup took ${min(Date.now() - started)} minutes`);
    }
  },
};
