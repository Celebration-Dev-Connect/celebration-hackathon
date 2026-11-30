// `smoke-test [--keep]`: the real team path with throwaway test teams (FR-017, SC-007).
// For each starter: repo from template → init → first deploy (creates the database, FR-013a) →
// URL 200 → save a record → redeploy (finds the same database) → same URL and record still there.
// Then cross-team isolation, the deploy role's limits, forged-token refusals, and a tag audit.
// Cleans up only its own `<prefix>-test-*` resources, on pass or fail, unless --keep.

import { execFile } from "node:child_process";
import { generateKeyPairSync, randomUUID, sign } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Command, Context } from "../lib/context.ts";
import { json, must } from "../lib/exec.ts";
import { eventNames, names } from "../lib/naming.ts";
import { landingZone, runDbAdmin } from "./db.ts";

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

/** The secret version the app reads: it must not change between the first deploy and a redeploy. */
export function currentVersionId(described: unknown): string | undefined {
  const stages = (described as { VersionIdsToStages?: Record<string, string[]> })
    ?.VersionIdsToStages;
  return Object.entries(stages ?? {}).find(([, s]) => s.includes("AWSCURRENT"))?.[0];
}

/** Self-signed GitHub-style tokens the db-provisioner must refuse (T084). `kid` may be one of
 *  GitHub's real key ids, so the check fails on the signature, not just the key lookup. */
export function forgedTokens(opts: {
  org: string;
  orgId: number;
  prefix: string;
  slug: string;
  kid: string;
  now?: number;
}): Record<string, string> {
  const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const now = opts.now ?? Math.floor(Date.now() / 1000);
  const b64 = (v: object) => Buffer.from(JSON.stringify(v)).toString("base64url");
  const make = (claims: Record<string, unknown>) => {
    const h = b64({ alg: "RS256", typ: "JWT", kid: opts.kid });
    const p = b64({
      iss: "https://token.actions.githubusercontent.com",
      aud: "launchpad-db-provision",
      iat: now,
      nbf: now,
      exp: now + 300,
      repository: `${opts.org}/${opts.prefix}-${opts.slug}`,
      repository_owner: opts.org,
      repository_owner_id: String(opts.orgId),
      run_id: "0",
      ...claims,
    });
    return `${h}.${p}.${sign("RSA-SHA256", Buffer.from(`${h}.${p}`), privateKey).toString("base64url")}`;
  };
  return {
    "self-signed": make({}),
    "wrong audience": make({ aud: "sts.amazonaws.com" }),
    expired: make({ iat: now - 3600, nbf: now - 3600, exp: now - 1800 }),
    "the scoreboard's repo": make({ repository: `${opts.org}/${opts.prefix}-scoreboard` }),
  };
}

/** The Deploy run's log for the latest run in a team repo. */
async function lastDeployLog(ctx: Context, repo: string): Promise<string> {
  const full = `${ctx.event.org}/${repo}`;
  const listed = await must(
    ctx.clis.gh([
      "run",
      "list",
      "-R",
      full,
      "--workflow",
      "deploy.yml",
      "--limit",
      "1",
      "--json",
      "databaseId",
    ]),
    "gh",
    ["run", "list"],
  );
  const id = json<{ databaseId: number }[]>(listed)?.[0]?.databaseId;
  if (!id) throw new Error("no Deploy run found");
  return (
    await must(ctx.clis.gh(["run", "view", String(id), "-R", full, "--log"]), "gh", ["run", "view"])
  ).stdout;
}

async function secretVersion(ctx: Context, slug: string): Promise<string | undefined> {
  const out = await ctx.clis.aws([
    "secretsmanager",
    "describe-secret",
    "--secret-id",
    names(ctx.event.prefix, slug).databaseSecret,
    "--output",
    "json",
  ]);
  return out.code === 0 ? currentVersionId(json(out)) : undefined;
}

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

  await step(ctx, `${label} ./launchpad init ${team.starter} and push`, async () => {
    team.dir = join(workDir, team.slug);
    await sh(workDir, "gh", ["repo", "clone", `${org}/${team.repo}`, team.dir, "--", "--quiet"]);
    await sh(team.dir, "sh", ["./launchpad", "init", team.starter]);
    await sh(team.dir, "git", ["push", "--quiet", "origin", "main"]);
  });

  team.url = await step(
    ctx,
    `${label} ./launchpad deploy (first deploy creates the database)`,
    async () => {
      if (await secretVersion(ctx, team.slug)) throw new Error("the database already existed");
      const url = await deploy(team);
      const log = await lastDeployLog(ctx, team.repo);
      if (!log.includes("Created your team's database."))
        throw new Error("the first deploy didn't say it created the database");
      await waitFor200(url);
      return url;
    },
  );
  const firstVersion = await secretVersion(ctx, team.slug);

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
    if (!(await lastDeployLog(ctx, team.repo)).includes("Found your team's database."))
      throw new Error("the redeploy didn't find the database");
    const version = await secretVersion(ctx, team.slug);
    if (!version || version !== firstVersion)
      throw new Error(`the database secret changed on redeploy (${firstVersion} → ${version})`);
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

/** The deploy role may invoke the db-provisioner and nothing else of Lambda, and can't run tasks. */
async function checkDeployRoleLimits(ctx: Context): Promise<void> {
  const lz = await landingZone(ctx);
  const account = json<{ Account: string }>(
    await ctx.clis.aws(["sts", "get-caller-identity", "--output", "json"]),
  )!.Account;
  const fn = (name: string) => `arn:aws:lambda:${ctx.event.region}:${account}:function:${name}`;
  const cases: [string, string, string][] = [
    ["ecs:RunTask", "*", "explicitDeny"],
    ["lambda:InvokeFunction", fn(lz.db_provisioner_function), "allowed"],
    ["lambda:InvokeFunction", fn(`${lz.db_provisioner_function}-other`), "implicitDeny"],
  ];
  const wrong: string[] = [];
  for (const [action, resource, expected] of cases) {
    const result = json<{ EvaluationResults: { EvalDecision: string }[] }>(
      await must(
        ctx.clis.aws([
          "iam",
          "simulate-principal-policy",
          "--policy-source-arn",
          lz.team_deploy_role_arn,
          "--action-names",
          action,
          "--resource-arns",
          resource,
          "--output",
          "json",
        ]),
        "aws",
        ["iam", "simulate-principal-policy"],
      ),
    );
    const decision = result?.EvaluationResults[0]?.EvalDecision;
    if (decision !== expected)
      wrong.push(`${action} on ${resource}: ${decision}, expected ${expected}`);
  }
  if (wrong.length) throw new Error(wrong.join("; "));
}

/** Forged tokens get `denied` and create nothing (T084, spec US6 scenario 6). */
async function checkForgedTokens(ctx: Context, workDir: string): Promise<void> {
  const lz = await landingZone(ctx);
  const slug = `test-forged${randomUUID().slice(0, 4)}`;
  const jwks = (await (
    await fetch("https://token.actions.githubusercontent.com/.well-known/jwks")
  ).json()) as { keys: { kid: string }[] };
  const tokens = forgedTokens({
    org: ctx.event.org,
    orgId: ctx.event.githubOrgId,
    prefix: ctx.event.prefix,
    slug,
    kid: jwks.keys[0]?.kid ?? "unknown",
  });
  const problems: string[] = [];
  for (const [label, idToken] of Object.entries(tokens)) {
    const payload = join(workDir, "forged.json");
    const outFile = join(workDir, "forged-out.json");
    writeFileSync(payload, JSON.stringify({ idToken }));
    await must(
      ctx.clis.aws([
        "lambda",
        "invoke",
        "--function-name",
        lz.db_provisioner_function,
        "--cli-binary-format",
        "raw-in-base64-out",
        "--payload",
        `file://${payload}`,
        outFile,
      ]),
      "aws",
      ["lambda", "invoke"],
    );
    const status = (JSON.parse(readFileSync(outFile, "utf8")) as { status?: string }).status;
    if (status !== "denied") problems.push(`${label} → ${status}`);
  }
  if (await secretVersion(ctx, slug)) problems.push(`a secret exists for ${slug}`);
  const { exitCode } = await runDbAdmin(ctx, ["size", slug]);
  if (exitCode === 0) problems.push(`a database exists for ${slug}`);
  if (problems.length) throw new Error(problems.join("; "));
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
      await step(ctx, "the deploy role can invoke the db-provisioner but can't run tasks", () =>
        checkDeployRoleLimits(ctx),
      );
      await step(ctx, "forged tokens are denied and create nothing", () =>
        checkForgedTokens(ctx, workDir),
      );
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
