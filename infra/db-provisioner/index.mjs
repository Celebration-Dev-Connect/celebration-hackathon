// @ts-check
// db-provisioner: creates a team's database on its first deploy (FR-013a/b, research R13,
// contracts/db-provisioner.md). The only input is a GitHub OIDC token; the slug comes from its
// verified `repository` claim, and db-admin runs with a command this code builds itself.

import { createTokenVerifier, DeniedError } from "./token.mjs";

/**
 * @typedef {"created" | "exists" | "needs-host" | "failed" | "denied"} Status
 * @typedef {{ status: Status, slug: string, message: string }} Result
 * @typedef {{
 *   PREFIX: string, ORG: string, ORG_ID: string, CLUSTER: string, TASK_DEFINITION: string,
 *   SUBNETS: string, APPS_SG: string, SECRET_PREFIX: string,
 * }} Env
 * @typedef {{
 *   secretExists(id: string): Promise<boolean>,
 *   runTask(input: import("@aws-sdk/client-ecs").RunTaskCommandInput): Promise<string>,
 *   describeTask(cluster: string, taskArn: string):
 *     Promise<{ lastStatus?: string, exitCode?: number, reason?: string }>,
 * }} Aws
 * @typedef {{
 *   env: Env,
 *   aws: Aws,
 *   verify?: (token: unknown) => Promise<import("./token.mjs").Caller>,
 *   log?: (line: string) => void,
 *   sleep?: (ms: number) => Promise<void>,
 *   now?: () => number,
 * }} Deps
 */

const POLL_MS = 5_000;
const WAIT_MS = 270_000;

/** @param {Status} status @param {string} slug @returns {string} */
export function messageFor(status, slug) {
  switch (status) {
    case "created":
      return "Created your team's database.";
    case "exists":
      return "Found your team's database.";
    case "needs-host":
      return `Your team's database needs a host to fix it. Ask Chase or Caleb to run \`db create ${slug}\`.`;
    case "failed":
      return "Couldn't create your team's database just now. Run the deploy again, or ask a host.";
    default:
      return "This repo can't create a Launchpad database.";
  }
}

/** @param {Deps} deps */
export function createHandler(deps) {
  const { env, aws } = deps;
  const verify =
    deps.verify ?? createTokenVerifier({ org: env.ORG, orgId: env.ORG_ID, prefix: env.PREFIX });
  const log = deps.log ?? ((line) => console.log(line));
  const sleep = deps.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
  const now = deps.now ?? (() => Date.now());

  /** @param {Status} status @param {string} slug @param {Record<string, unknown>} [extra] */
  function done(status, slug, extra = {}) {
    log(JSON.stringify({ status, slug, ...extra }));
    return { status, slug, message: messageFor(status, slug) };
  }

  /** @param {string} slug @returns {Promise<Status>} */
  async function provision(slug) {
    const taskArn = await aws.runTask({
      cluster: env.CLUSTER,
      taskDefinition: env.TASK_DEFINITION,
      launchType: "FARGATE",
      count: 1,
      startedBy: "db-provisioner",
      networkConfiguration: {
        awsvpcConfiguration: {
          subnets: env.SUBNETS.split(","),
          securityGroups: [env.APPS_SG],
          assignPublicIp: "ENABLED",
        },
      },
      overrides: { containerOverrides: [{ name: "db-admin", command: ["provision", slug] }] },
    });
    const deadline = now() + WAIT_MS;
    while (now() < deadline) {
      await sleep(POLL_MS);
      const task = await aws.describeTask(env.CLUSTER, taskArn);
      if (task.lastStatus !== "STOPPED") continue;
      if (task.exitCode === 0) return "created";
      if (task.exitCode === 3) return "needs-host";
      log(JSON.stringify({ slug, taskArn, exitCode: task.exitCode, reason: task.reason }));
      return "failed";
    }
    log(JSON.stringify({ slug, taskArn, timedOut: true }));
    return "failed";
  }

  /** @param {unknown} event @returns {Promise<Result>} */
  return async function handler(event) {
    // Only the token is read. Nothing else the caller sends can steer what happens.
    const token =
      event && typeof event === "object" ? /** @type {any} */ (event).idToken : undefined;
    let caller;
    try {
      caller = await verify(token);
    } catch (error) {
      const reason = error instanceof DeniedError ? error.message : "verification error";
      return done("denied", "", { reason });
    }
    const { slug, repository, runId } = caller;
    const context = { repository, runId };
    try {
      if (await aws.secretExists(`${env.SECRET_PREFIX}${slug}/database-url`))
        return done("exists", slug, context);
      return done(await provision(slug), slug, context);
    } catch (error) {
      return done("failed", slug, {
        ...context,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  };
}

/** @returns {Promise<Aws>} */
async function sdkAws() {
  const ecs = await import("@aws-sdk/client-ecs");
  const sm = await import("@aws-sdk/client-secrets-manager");
  const ecsClient = new ecs.ECSClient({});
  const smClient = new sm.SecretsManagerClient({});
  return {
    async secretExists(id) {
      try {
        await smClient.send(new sm.DescribeSecretCommand({ SecretId: id }));
        return true;
      } catch (error) {
        if (error instanceof sm.ResourceNotFoundException) return false;
        throw error;
      }
    },
    async runTask(input) {
      const out = await ecsClient.send(new ecs.RunTaskCommand(input));
      const arn = out.tasks?.[0]?.taskArn;
      if (!arn) throw new Error(`db-admin didn't start: ${JSON.stringify(out.failures)}`);
      return arn;
    },
    async describeTask(cluster, taskArn) {
      const out = await ecsClient.send(new ecs.DescribeTasksCommand({ cluster, tasks: [taskArn] }));
      const task = out.tasks?.[0];
      const container = task?.containers?.[0];
      return {
        lastStatus: task?.lastStatus,
        exitCode: container?.exitCode,
        reason: container?.reason ?? task?.stoppedReason,
      };
    },
  };
}

/** @type {((event: unknown) => Promise<Result>) | undefined} */
let warm;

/** Lambda entry point. Built once per container so GitHub's keys stay cached. */
export async function handler(/** @type {unknown} */ event) {
  if (!warm) {
    const e = process.env;
    /** @type {Env} */
    const env = {
      PREFIX: e.PREFIX ?? "",
      ORG: e.ORG ?? "",
      ORG_ID: e.ORG_ID ?? "",
      CLUSTER: e.CLUSTER ?? "",
      TASK_DEFINITION: e.TASK_DEFINITION ?? "",
      SUBNETS: e.SUBNETS ?? "",
      APPS_SG: e.APPS_SG ?? "",
      SECRET_PREFIX: e.SECRET_PREFIX ?? "",
    };
    for (const [name, value] of Object.entries(env))
      if (!value) throw new Error(`Missing environment variable ${name}`);
    warm = createHandler({ env, aws: await sdkAws() });
  }
  return warm(event);
}
