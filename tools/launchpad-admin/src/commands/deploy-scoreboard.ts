// `deploy-scoreboard`: build the scoreboard, push it, and create or update its Express service
// (spec 001 contracts/deploy.md). Organizer laptop only: admin credentials and Docker. Team deploy
// roles are denied this service.

import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Command, Context } from "../lib/context.ts";
import { must } from "../lib/exec.ts";
import {
  buildAndPush,
  initLandingZone,
  readLandingZoneOutputs,
  type LandingZoneOutputs,
} from "./setup.ts";

export interface ScoreboardDeploy {
  prefix: string;
  region: string;
  account: string;
  eventTag: { key: string; value: string };
  theme: string;
  image: string;
  lz: LandingZoneOutputs;
  databaseSecretArn: string;
  github: { org: string; clientId: string; callbackUrl: string; hostIds: [string, string] };
  githubClientSecretArn: string;
  githubSessionSecretArn: string;
  launchpadSyncTokenArn: string;
  rsvp?: { origin: string; closesAt: string };
}

export const SCOREBOARD_CPU = "512";
export const SCOREBOARD_MEMORY = "1024";

export function scoreboardNames(d: Pick<ScoreboardDeploy, "prefix" | "region" | "account" | "lz">) {
  const service = `${d.prefix}-scoreboard`;
  return {
    service,
    serviceArn: `arn:aws:ecs:${d.region}:${d.account}:service/${d.lz.cluster}/${service}`,
    logGroup: `/launchpad/${d.prefix}/scoreboard`,
  };
}

/** The hosted container receives secrets by ARN, separate from its plain configuration. */
export function scoreboardContainer(d: ScoreboardDeploy) {
  const { logGroup } = scoreboardNames(d);
  const env: Record<string, string> = {
    PORT: "8080",
    THEME: d.theme,
    SCOREBOARD_AUTH_MODE: "hosted",
    GITHUB_ORG: d.github.org,
    GITHUB_APP_CLIENT_ID: d.github.clientId,
    GITHUB_CALLBACK_URL: d.github.callbackUrl,
    GITHUB_HOST_IDS: d.github.hostIds.join(","),
    AWS_REGION: d.region,
    LAUNCHPAD_PREFIX: d.prefix,
    LAUNCHPAD_CLUSTER: d.lz.cluster,
    LAUNCHPAD_PAUSED_IMAGE: `${d.lz.paused_repo_url}:latest`,
    LAUNCHPAD_DB_ADMIN_TASK: d.lz.db_admin_task_definition,
    LAUNCHPAD_SUBNETS: d.lz.subnets,
    LAUNCHPAD_APPS_SG: d.lz.apps_sg_id,
    ...(d.rsvp && { RSVP_ORIGIN: d.rsvp.origin, RSVP_CLOSES_AT: d.rsvp.closesAt }),
  };
  return {
    image: d.image,
    containerPort: 8080,
    environment: Object.entries(env).map(([name, value]) => ({ name, value })),
    secrets: [
      { name: "DATABASE_URL", valueFrom: d.databaseSecretArn },
      { name: "GITHUB_APP_CLIENT_SECRET", valueFrom: d.githubClientSecretArn },
      { name: "GITHUB_SESSION_SECRET", valueFrom: d.githubSessionSecretArn },
      { name: "LAUNCHPAD_SYNC_TOKEN", valueFrom: d.launchpadSyncTokenArn },
    ],
    awsLogsConfiguration: { logGroup, logStreamPrefix: "scoreboard" },
  };
}

export function createServiceArgs(d: ScoreboardDeploy): string[] {
  const { service } = scoreboardNames(d);
  return [
    "ecs",
    "create-express-gateway-service",
    "--cluster",
    d.lz.cluster,
    "--service-name",
    service,
    "--primary-container",
    JSON.stringify(scoreboardContainer(d)),
    "--execution-role-arn",
    d.lz.scoreboard_execution_role_arn,
    "--task-role-arn",
    d.lz.scoreboard_task_role_arn,
    "--infrastructure-role-arn",
    d.lz.express_infrastructure_role_arn,
    "--cpu",
    SCOREBOARD_CPU,
    "--memory",
    SCOREBOARD_MEMORY,
    "--health-check-path",
    "/healthz",
    "--scaling-target",
    JSON.stringify({ minTaskCount: 1, maxTaskCount: 1 }),
    "--network-configuration",
    JSON.stringify({ securityGroups: [d.lz.apps_sg_id], subnets: d.lz.subnets.split(",") }),
    "--tags",
    JSON.stringify([{ key: d.eventTag.key, value: d.eventTag.value }]),
  ];
}

export function updateServiceArgs(d: ScoreboardDeploy): string[] {
  return [
    "ecs",
    "update-express-gateway-service",
    "--service-arn",
    scoreboardNames(d).serviceArn,
    "--primary-container",
    JSON.stringify(scoreboardContainer(d)),
    "--execution-role-arn",
    d.lz.scoreboard_execution_role_arn,
    "--task-role-arn",
    d.lz.scoreboard_task_role_arn,
    "--cpu",
    SCOREBOARD_CPU,
    "--memory",
    SCOREBOARD_MEMORY,
    "--health-check-path",
    "/healthz",
  ];
}

/** Same fast rollout as team apps: canary with no bake time (~4 min instead of ~10). */
export function fastRolloutArgs(d: ScoreboardDeploy): string[] {
  return [
    "ecs",
    "update-service",
    "--cluster",
    d.lz.cluster,
    "--service",
    scoreboardNames(d).service,
    "--deployment-configuration",
    JSON.stringify({
      strategy: "CANARY",
      bakeTimeInMinutes: 0,
      canaryConfiguration: { canaryPercent: 100.0, canaryBakeTimeInMinutes: 0 },
      maximumPercent: 200,
      minimumHealthyPercent: 100,
      deploymentCircuitBreaker: { enable: true, rollback: true },
    }),
  ];
}

async function secretArn(ctx: Context, name: string, generate = false): Promise<string> {
  const args = [
    "secretsmanager",
    "describe-secret",
    "--secret-id",
    name,
    "--query",
    "ARN",
    "--output",
    "text",
  ];
  const r = await ctx.clis.aws(args);
  if (r.code === 0 && r.stdout.trim().startsWith("arn:")) return r.stdout.trim();
  if (!generate || !r.stderr.includes("ResourceNotFoundException")) {
    throw new Error(`Could not locate secret ${name}. Check its setup and AWS access.`);
  }

  const directory = await mkdtemp(join(tmpdir(), "scoreboard-secret-"));
  try {
    const file = join(directory, "value");
    await writeFile(file, randomBytes(32).toString("base64url"), { mode: 0o600 });
    const { key, value } = ctx.event.eventTag;
    const created = await ctx.clis.aws([
      "secretsmanager",
      "create-secret",
      "--name",
      name,
      "--secret-string",
      `file://${file}`,
      "--tags",
      `Key=${key},Value=${value}`,
      "--query",
      "ARN",
      "--output",
      "text",
    ]);
    if (created.code === 0 && created.stdout.trim().startsWith("arn:"))
      return created.stdout.trim();
    if (created.stderr.includes("ResourceExistsException")) return secretArn(ctx, name);
    throw new Error(`Could not create scoreboard secret ${name}. Check AWS access and tags.`);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

async function ensureLogGroup(ctx: Context, logGroup: string): Promise<void> {
  const found = await ctx.clis.aws([
    "logs",
    "describe-log-groups",
    "--log-group-name-prefix",
    logGroup,
    "--query",
    `logGroups[?logGroupName=='${logGroup}'] | length(@)`,
    "--output",
    "text",
  ]);
  if (found.stdout.trim() === "1") return;
  const { key, value } = ctx.event.eventTag;
  const create = [
    "logs",
    "create-log-group",
    "--log-group-name",
    logGroup,
    "--tags",
    `${key}=${value}`,
  ];
  await must(ctx.clis.aws(create), "aws", create);
  const retention = [
    "logs",
    "put-retention-policy",
    "--log-group-name",
    logGroup,
    "--retention-in-days",
    "14",
  ];
  await must(ctx.clis.aws(retention), "aws", retention);
}

function gitSha(repoRoot: string): string {
  try {
    const sha = execFileSync("git", ["-C", repoRoot, "rev-parse", "--short=12", "HEAD"])
      .toString()
      .trim();
    const dirty = execFileSync("git", ["-C", repoRoot, "status", "--porcelain", "scoreboard"])
      .toString()
      .trim();
    return dirty ? `${sha}-dirty-${Date.now().toString(36)}` : sha;
  } catch {
    return `local-${Date.now().toString(36)}`;
  }
}

function flag(args: string[], name: string): string | undefined {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
}

export const deployScoreboard: Command = {
  name: "deploy-scoreboard",
  usage:
    "deploy-scoreboard [--theme <id>] [--skip-build --image <uri>] [--rsvp-origin <origin> --rsvp-closes-at <UTC ISO timestamp>]",
  summary: "Build, push, and deploy the scoreboard to the Launchpad cluster",
  async run(ctx, args) {
    const theme = flag(args, "--theme") ?? "christmas-2026";
    const { org, prefix, scoreboardGitHub, scoreboardUrl } = ctx.event;
    if (!scoreboardGitHub || !scoreboardUrl) {
      throw new Error("Set scoreboardUrl and scoreboardGitHub in event.json before deploying.");
    }
    const url = new URL(scoreboardUrl);
    if (
      url.protocol !== "https:" ||
      url.pathname !== "/" ||
      url.search ||
      url.hash ||
      url.username ||
      url.password
    ) {
      throw new Error("scoreboardUrl must be the scoreboard's HTTPS origin.");
    }
    const github = {
      ...scoreboardGitHub,
      org,
      callbackUrl: `${url.origin}/api/auth/github/callback`,
    };
    const rsvpOrigin = flag(args, "--rsvp-origin");
    const rsvpClosesAt = flag(args, "--rsvp-closes-at");
    let rsvp: ScoreboardDeploy["rsvp"];
    if (args.includes("--rsvp-origin") || args.includes("--rsvp-closes-at")) {
      const originUrl = rsvpOrigin ? URL.parse(rsvpOrigin) : null;
      const closesAt = rsvpClosesAt ? new Date(rsvpClosesAt) : null;
      if (
        !originUrl ||
        originUrl.protocol !== "https:" ||
        originUrl.origin !== rsvpOrigin ||
        !closesAt ||
        !Number.isFinite(closesAt.getTime())
      )
        throw new Error("Provide an HTTPS origin and a valid registration closing time together.");
      rsvp = { origin: originUrl.origin, closesAt: closesAt.toISOString() };
    }
    const secretBase = `launchpad/${prefix}/scoreboard`;
    const databaseSecretArn = await secretArn(ctx, `${secretBase}/database-url`);
    const githubClientSecretArn = await secretArn(ctx, `${secretBase}/github-client-secret`);
    const lz = await readLandingZoneOutputs(ctx, await initLandingZone(ctx));
    const account = (
      await must(
        ctx.clis.aws(["sts", "get-caller-identity", "--query", "Account", "--output", "text"]),
        "aws",
        ["sts"],
      )
    ).stdout.trim();
    const githubSessionSecretArn = await secretArn(
      ctx,
      `${secretBase}/github-session-secret`,
      true,
    );
    const launchpadSyncTokenArn = await secretArn(ctx, `${secretBase}/launchpad-sync-token`, true);

    let image = flag(args, "--image");
    if (!args.includes("--skip-build") || !image) {
      image = `${lz.scoreboard_repo_url}:${gitSha(ctx.repoRoot)}`;
      ctx.out.info(`building ${image} (a few minutes the first time)…`);
      await buildAndPush(ctx, join(ctx.repoRoot, "scoreboard"), image);
      ctx.out.ok("scoreboard image pushed");
    }

    const d: ScoreboardDeploy = {
      prefix: ctx.event.prefix,
      region: ctx.event.region,
      account,
      eventTag: ctx.event.eventTag,
      theme,
      image,
      lz,
      github,
      databaseSecretArn,
      githubClientSecretArn,
      githubSessionSecretArn,
      launchpadSyncTokenArn,
      rsvp,
    };
    const { service, serviceArn, logGroup } = scoreboardNames(d);
    await ensureLogGroup(ctx, logGroup);

    const exists =
      (await ctx.clis.aws(["ecs", "describe-express-gateway-service", "--service-arn", serviceArn]))
        .code === 0;
    if (exists) {
      const rollout = await ctx.clis.aws(fastRolloutArgs(d));
      if (rollout.code !== 0)
        ctx.out.skip("couldn't set the fast rollout; this deploy may take ~10 minutes");
      const update = updateServiceArgs(d);
      await must(ctx.clis.aws(update), "aws", update.slice(0, 2));
      ctx.out.ok(`updating ${service}`);
    } else {
      const create = createServiceArgs(d);
      await must(ctx.clis.aws(create), "aws", create.slice(0, 2));
      ctx.out.ok(`creating ${service} (the first deploy takes a few extra minutes)`);
      const rollout = await ctx.clis.aws(fastRolloutArgs(d));
      if (rollout.code !== 0) ctx.out.skip("couldn't set the fast rollout yet");
    }

    ctx.out.info("waiting for the scoreboard to be healthy (up to 15 minutes)…");
    const wait = ["ecs", "wait", "services-stable", "--cluster", lz.cluster, "--services", service];
    if ((await ctx.clis.aws(wait)).code !== 0) {
      ctx.out.fail(`${service} didn't become stable. Check the logs: ${logGroup}`);
      return;
    }
    const described = await must(
      ctx.clis.aws([
        "ecs",
        "describe-express-gateway-service",
        "--service-arn",
        serviceArn,
        "--query",
        "service.activeConfigurations[0].ingressPaths[0].endpoint",
        "--output",
        "text",
      ]),
      "aws",
      ["ecs", "describe-express-gateway-service"],
    );
    let deployedUrl = described.stdout.trim();
    if (!/^https?:/.test(deployedUrl)) deployedUrl = `https://${deployedUrl}`;
    deployedUrl = deployedUrl.replace(/\/$/, "");
    ctx.out.ok(`scoreboard is live: ${deployedUrl}`);
    ctx.out.info(
      `  projector: ${deployedUrl}/screen   hosts: ${deployedUrl}/host   attendees: ${deployedUrl}/`,
    );
    if (url.origin !== deployedUrl) {
      ctx.out.info(
        `Update event.json and the GitHub App callback to use ${deployedUrl}, redeploy, then run publish-template.`,
      );
    }
  },
};
