// `setup`: apply the landing zone and publish its settings as org Actions variables (FR-009).
// Safe to re-run. Shows the Terraform plan and asks before applying unless --yes is passed.

import { randomInt } from "node:crypto";
import { join } from "node:path";
import { createInterface } from "node:readline/promises";
import type { Command, Context } from "../lib/context.ts";
import { must } from "../lib/exec.ts";

export interface LandingZoneOutputs {
  cluster: string;
  subnets: string;
  apps_sg_id: string;
  task_execution_role_arn: string;
  scoreboard_execution_role_arn: string;
  express_infrastructure_role_arn: string;
  team_deploy_role_arn: string;
  db_admin_repo_url: string;
  db_admin_task_definition: string;
  db_admin_log_group: string;
  db_provisioner_function: string;
  paused_repo_url: string;
  scoreboard_repo_url: string;
  scoreboard_task_role_arn: string;
}

type TfOutput = Record<string, { value: unknown }>;

export async function confirm(question: string): Promise<boolean> {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    return /^y(es)?$/i.test((await rl.question(`${question} [y/N] `)).trim());
  } finally {
    rl.close();
  }
}

async function terraform(ctx: Context, dir: string, args: string[]) {
  const full = [`-chdir=${dir}`, ...args];
  return must(ctx.clis.run("terraform", full), "terraform", full);
}

export async function bootstrapStateBucket(ctx: Context): Promise<string> {
  // In GitHub Actions (the teardown button) there's no local bootstrap state; the production
  // environment provides the bucket name instead.
  if (process.env.LAUNCHPAD_STATE_BUCKET) return process.env.LAUNCHPAD_STATE_BUCKET;
  const dir = join(ctx.repoRoot, "infra", "bootstrap");
  const result = await ctx.clis.run("terraform", [`-chdir=${dir}`, "output", "-json"]);
  const outputs =
    result.code === 0 && result.stdout.trim() ? (JSON.parse(result.stdout) as TfOutput) : {};
  const bucket = outputs.state_bucket?.value;
  if (typeof bucket !== "string" || !bucket) {
    throw new Error(
      "No bootstrap state found. Run it once first: cd infra/bootstrap && terraform init && terraform apply",
    );
  }
  return bucket;
}

/** event.json's githubOrgId must be the org GitHub reports: the db-provisioner trusts it. */
export async function checkGithubOrgId(ctx: Context): Promise<void> {
  const args = ["api", `orgs/${ctx.event.org}`, "--jq", ".id"];
  const actual = (await must(ctx.clis.gh(args), "gh", args)).stdout.trim();
  if (actual !== String(ctx.event.githubOrgId)) {
    throw new Error(
      `event.json githubOrgId is ${ctx.event.githubOrgId} but GitHub says ${ctx.event.org} is ${actual}`,
    );
  }
}

export function landingZoneVars(ctx: Context): string[] {
  const { prefix, region, org, githubOrgId, eventTag } = ctx.event;
  return [
    `-var=prefix=${prefix}`,
    `-var=region=${region}`,
    `-var=github_org=${org}`,
    `-var=github_org_id=${githubOrgId}`,
    `-var=event_tag={key="${eventTag.key}",value="${eventTag.value}"}`,
  ];
}

export async function initLandingZone(ctx: Context): Promise<string> {
  const dir = join(ctx.repoRoot, "infra", "landing-zone");
  const bucket = await bootstrapStateBucket(ctx);
  await terraform(ctx, dir, [
    "init",
    "-input=false",
    "-reconfigure",
    `-backend-config=bucket=${bucket}`,
    `-backend-config=region=${ctx.event.region}`,
  ]);
  return dir;
}

export async function readLandingZoneOutputs(
  ctx: Context,
  dir: string,
): Promise<LandingZoneOutputs> {
  const result = await terraform(ctx, dir, ["output", "-json"]);
  const raw = JSON.parse(result.stdout) as TfOutput;
  const pick = (key: keyof LandingZoneOutputs) => {
    const value = raw[key]?.value;
    if (typeof value !== "string" || !value)
      throw new Error(`Landing zone output "${key}" is missing`);
    return value;
  };
  return {
    cluster: pick("cluster"),
    subnets: pick("subnets"),
    apps_sg_id: pick("apps_sg_id"),
    task_execution_role_arn: pick("task_execution_role_arn"),
    scoreboard_execution_role_arn: pick("scoreboard_execution_role_arn"),
    express_infrastructure_role_arn: pick("express_infrastructure_role_arn"),
    team_deploy_role_arn: pick("team_deploy_role_arn"),
    db_admin_repo_url: pick("db_admin_repo_url"),
    db_admin_task_definition: pick("db_admin_task_definition"),
    db_admin_log_group: pick("db_admin_log_group"),
    db_provisioner_function: pick("db_provisioner_function"),
    paused_repo_url: pick("paused_repo_url"),
    scoreboard_repo_url: pick("scoreboard_repo_url"),
    scoreboard_task_role_arn: pick("scoreboard_task_role_arn"),
  };
}

/** The org Actions variables team Deploy workflows read (contracts/deploy-workflow.md). */
export function orgVariables(ctx: Context, out: LandingZoneOutputs): Record<string, string> {
  return {
    LAUNCHPAD_PREFIX: ctx.event.prefix,
    LAUNCHPAD_REGION: ctx.event.region,
    LAUNCHPAD_EVENT_TAG: `${ctx.event.eventTag.key}=${ctx.event.eventTag.value}`,
    LAUNCHPAD_CLUSTER: out.cluster,
    LAUNCHPAD_ROLE_ARN: out.team_deploy_role_arn,
    LAUNCHPAD_EXECUTION_ROLE_ARN: out.task_execution_role_arn,
    LAUNCHPAD_INFRA_ROLE_ARN: out.express_infrastructure_role_arn,
    LAUNCHPAD_APPS_SG: out.apps_sg_id,
    LAUNCHPAD_SUBNETS: out.subnets,
    LAUNCHPAD_DB_PROVISIONER: out.db_provisioner_function,
  };
}

export async function syncOrgVariables(ctx: Context, vars: Record<string, string>): Promise<void> {
  const { org } = ctx.event;
  const listed = await ctx.clis.gh(["variable", "list", "--org", org, "--json", "name,value"]);
  if (listed.code !== 0) {
    if (/admin:org/.test(listed.stderr)) {
      throw new Error(
        "gh needs the admin:org scope to set org variables. Run: gh auth refresh -h github.com -s admin:org",
      );
    }
    throw new Error(`Couldn't list org variables: ${listed.stderr.trim()}`);
  }
  const existing = new Map(
    (JSON.parse(listed.stdout || "[]") as { name: string; value: string }[]).map((v) => [
      v.name,
      v.value,
    ]),
  );
  for (const [name, value] of Object.entries(vars)) {
    if (existing.get(name) === value) {
      ctx.out.skip(`org variable ${name} already set`);
      continue;
    }
    const args = ["variable", "set", name, "--org", org, "--visibility", "all", "--body", value];
    await must(ctx.clis.gh(args), "gh", args);
    ctx.out.ok(`org variable ${name} = ${value}`);
  }
}

export async function checkOidcSubject(ctx: Context): Promise<void> {
  const result = await ctx.clis.gh(["api", `orgs/${ctx.event.org}/actions/oidc/customization/sub`]);
  if (result.code !== 0 && /404|No Actions OIDC custom sub/.test(result.stdout + result.stderr)) {
    ctx.out.ok("org uses GitHub's standard OIDC subject (repo:Org/repo:…)");
    return;
  }
  if (result.code === 0) {
    ctx.out.fail(
      "org has a custom OIDC subject template: the trust policy only covers the standard and immutable formats (see infra/README.md)",
    );
    return;
  }
  ctx.out.skip(`couldn't check the org OIDC subject (${result.stderr.trim()})`);
}

/** Build an image on this laptop (linux/amd64, what Fargate runs) and push it to ECR. */
export async function buildAndPush(ctx: Context, contextDir: string, image: string): Promise<void> {
  if ((await ctx.clis.run("docker", ["info"])).code !== 0) {
    throw new Error("Docker isn't running. Start Docker Desktop, then re-run setup.");
  }
  const registry = image.split("/")[0]!;
  const password = await must(ctx.clis.aws(["ecr", "get-login-password"]), "aws", [
    "ecr",
    "get-login-password",
  ]);
  const login = ["login", "--username", "AWS", "--password-stdin", registry];
  await must(ctx.clis.run("docker", login, { input: password.stdout }), "docker", login);
  const build = [
    "buildx",
    "build",
    "--platform",
    "linux/amd64",
    "--push",
    "--tag",
    image,
    contextDir,
  ];
  await must(ctx.clis.run("docker", build), "docker", ["buildx", "build", image]);
}

const WORDS = [
  "star",
  "manger",
  "angel",
  "candle",
  "cocoa",
  "sleigh",
  "carol",
  "lamb",
  "gold",
  "myrrh",
  "shepherd",
  "snow",
];

/** A passcode hosts can say out loud and type on a phone, e.g. "candle-myrrh-4817". */
export function friendlyPasscode(pick: (n: number) => number = randomInt): string {
  return `${WORDS[pick(WORDS.length)]}-${WORDS[pick(WORDS.length)]}-${1000 + pick(9000)}`;
}

/** The scoreboard's database and host passcode (spec 001). Safe to re-run: never replaces either. */
export async function prepareScoreboard(ctx: Context): Promise<void> {
  const { runDbAdmin } = await import("./db.ts");
  const created = await runDbAdmin(ctx, ["create", "scoreboard"]);
  if (created.exitCode !== 0) throw new Error(`scoreboard database: ${created.output}`);
  ctx.out.ok(`scoreboard database ready (${created.output.split("\n").at(-1)?.trim()})`);

  const name = `launchpad/${ctx.event.prefix}/scoreboard/passcode`;
  const exists =
    (await ctx.clis.aws(["secretsmanager", "describe-secret", "--secret-id", name])).code === 0;
  if (exists) {
    ctx.out.skip("scoreboard host passcode already set (kept as is)");
    return;
  }
  const passcode = process.env.SCOREBOARD_PASSCODE || friendlyPasscode();
  const { key, value } = ctx.event.eventTag;
  const args = [
    "secretsmanager",
    "create-secret",
    "--name",
    name,
    "--secret-string",
    passcode,
    "--tags",
    `Key=${key},Value=${value}`,
  ];
  await must(ctx.clis.aws(args), "aws", ["secretsmanager", "create-secret", name]);
  ctx.out.ok("scoreboard host passcode stored in Secrets Manager");
  if (!process.env.SCOREBOARD_PASSCODE) {
    ctx.out.info(`Host passcode (shown once; share it with Caleb): ${passcode}`);
  }
}

export const setup: Command = {
  name: "setup",
  usage: "setup [--yes] [--plan-only] [--skip-images] [--skip-scoreboard]",
  summary: "Apply the landing zone and set org Actions variables",
  async run(ctx, args) {
    const yes = args.includes("--yes");
    const planOnly = args.includes("--plan-only");

    await checkOidcSubject(ctx);
    await checkGithubOrgId(ctx);
    const dir = await initLandingZone(ctx);
    ctx.out.ok("landing zone initialized against the bootstrap state bucket");

    const planFile = "launchpad.tfplan";
    const plan = await ctx.clis.run("terraform", [
      `-chdir=${dir}`,
      "plan",
      "-input=false",
      "-no-color",
      "-detailed-exitcode",
      `-out=${planFile}`,
      ...landingZoneVars(ctx),
    ]);
    if (plan.code === 1) throw new Error(`terraform plan failed:\n${plan.stderr || plan.stdout}`);
    if (plan.code === 0) {
      ctx.out.skip("landing zone already up to date");
    } else {
      console.log(plan.stdout);
      if (planOnly) {
        ctx.out.skip("plan only: nothing applied");
        return;
      }
      if (!yes && !(await confirm("Apply this plan to AWS?"))) {
        ctx.out.skip("not applied (answer was no)");
        return;
      }
      await terraform(ctx, dir, ["apply", "-input=false", planFile]);
      ctx.out.ok("landing zone applied");
    }

    const outputs = await readLandingZoneOutputs(ctx, dir);
    await syncOrgVariables(ctx, orgVariables(ctx, outputs));

    if (args.includes("--skip-images")) {
      ctx.out.skip("images not rebuilt (--skip-images)");
    } else {
      for (const [name, repo] of [
        ["db-admin", outputs.db_admin_repo_url],
        ["paused", outputs.paused_repo_url],
      ] as const) {
        const image = `${repo}:latest`;
        await buildAndPush(ctx, join(ctx.repoRoot, "infra", name), image);
        ctx.out.ok(`${name} image pushed (${image})`);
      }
    }

    if (args.includes("--skip-scoreboard")) {
      ctx.out.skip("scoreboard database and passcode not checked (--skip-scoreboard)");
    } else {
      await prepareScoreboard(ctx);
    }
  },
};
