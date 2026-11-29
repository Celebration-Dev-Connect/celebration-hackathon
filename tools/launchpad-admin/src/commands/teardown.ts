// `teardown --confirm <prefix>`: delete every Launchpad AWS resource (FR-009a/b/c).
// On demand only: never scheduled. Lists everything first. NEVER touches GitHub: people stay in
// the org and team repos stay editable. Fails if anything carrying the event tag remains.

import { createInterface } from "node:readline/promises";
import type { Command, Context } from "../lib/context.ts";
import { json, must } from "../lib/exec.ts";
import { eventNames } from "../lib/naming.ts";
import { initLandingZone, landingZoneVars } from "./setup.ts";

/** How long to wait between leftover checks (the tagging index can lag). Tests set 0. */
export const timing = { retryMs: 10_000 };

export interface TaggedResource {
  ResourceARN: string;
}

export async function listTagged(ctx: Context): Promise<string[]> {
  const { key, value } = ctx.event.eventTag;
  const result = await must(
    ctx.clis.aws([
      "resourcegroupstaggingapi",
      "get-resources",
      "--tag-filters",
      `Key=${key},Values=${value}`,
      "--output",
      "json",
    ]),
    "aws",
    ["resourcegroupstaggingapi", "get-resources"],
  );
  const parsed = json<{ ResourceTagMappingList: TaggedResource[] }>(result);
  return (parsed?.ResourceTagMappingList ?? []).map((r) => r.ResourceARN);
}

async function ask(question: string): Promise<boolean> {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    return /^y(es)?$/i.test((await rl.question(`${question} [y/N] `)).trim());
  } finally {
    rl.close();
  }
}

/** Each step deletes one kind of resource. Exported so tests can check order and contents. */
export function teardownSteps(ctx: Context) {
  const { prefix } = ctx.event;
  const ev = eventNames(prefix);
  const aws = (args: string[]) => ctx.clis.aws([...args, "--output", "json"]);

  return [
    {
      name: "close the Launchpad (deploys now say it's closed)",
      run: async () => {
        await aws([
          "ssm",
          "put-parameter",
          "--name",
          ev.closedParam,
          "--type",
          "String",
          "--value",
          "true",
          "--overwrite",
        ]);
      },
    },
    {
      name: "delete team apps and the scoreboard (Express services)",
      run: async () => {
        const listed = json<{ serviceArns: string[] }>(
          await aws(["ecs", "list-services", "--cluster", ev.cluster]),
        );
        const arns = (listed?.serviceArns ?? []).filter((arn) =>
          arn.split("/").at(-1)!.startsWith(`${prefix}-`),
        );
        for (const arn of arns) {
          await aws(["ecs", "delete-express-gateway-service", "--service-arn", arn]);
          ctx.out.info(`deleting ${arn.split("/").at(-1)}`);
        }
        if (arns.length) {
          await aws([
            "ecs",
            "wait",
            "services-inactive",
            "--cluster",
            ev.cluster,
            "--services",
            ...arns,
          ]);
        }
      },
    },
    {
      name: "delete team image repositories",
      run: async () => {
        const repos = json<{ repositories: { repositoryName: string }[] }>(
          await aws(["ecr", "describe-repositories"]),
        );
        for (const r of repos?.repositories ?? []) {
          if (r.repositoryName.startsWith(`${prefix}/`)) {
            await aws([
              "ecr",
              "delete-repository",
              "--repository-name",
              r.repositoryName,
              "--force",
            ]);
          }
        }
      },
    },
    {
      name: "delete team database secrets",
      run: async () => {
        const secrets = json<{ SecretList: { Name: string }[] }>(
          await aws([
            "secretsmanager",
            "list-secrets",
            "--filters",
            `Key=name,Values=launchpad/${prefix}/`,
          ]),
        );
        for (const s of secrets?.SecretList ?? []) {
          await aws([
            "secretsmanager",
            "delete-secret",
            "--secret-id",
            s.Name,
            "--force-delete-without-recovery",
          ]);
        }
      },
    },
    {
      name: "delete app log groups",
      run: async () => {
        for (const logPrefix of [`/launchpad/${prefix}/`, `/aws/ecs/${ev.cluster}/`]) {
          const groups = json<{ logGroups: { logGroupName: string }[] }>(
            await aws(["logs", "describe-log-groups", "--log-group-name-prefix", logPrefix]),
          );
          for (const g of groups?.logGroups ?? []) {
            await aws(["logs", "delete-log-group", "--log-group-name", g.logGroupName]);
          }
        }
      },
    },
    {
      name: "delete held and last-image settings",
      run: async () => {
        const params = json<{ Parameters: { Name: string }[] }>(
          await aws([
            "ssm",
            "get-parameters-by-path",
            "--path",
            `/launchpad/${prefix}`,
            "--recursive",
          ]),
        );
        for (const p of params?.Parameters ?? []) {
          if (p.Name !== ev.closedParam) await aws(["ssm", "delete-parameter", "--name", p.Name]);
        }
      },
    },
    {
      name: "destroy the landing zone (database, roles, cluster)",
      run: async () => {
        const dir = await initLandingZone(ctx);
        const args = [
          `-chdir=${dir}`,
          "destroy",
          "-input=false",
          "-auto-approve",
          "-no-color",
          ...landingZoneVars(ctx),
        ];
        await must(ctx.clis.run("terraform", args), "terraform", ["destroy"]);
      },
    },
  ];
}

export const teardown: Command = {
  name: "teardown",
  usage: "teardown --confirm <prefix> [--yes]",
  summary: "Delete every Launchpad AWS resource (never GitHub)",
  async run(ctx, args) {
    const i = args.indexOf("--confirm");
    const word = i >= 0 ? args[i + 1] : undefined;
    if (word !== ctx.event.prefix) {
      ctx.out.fail(
        `Refusing: pass --confirm ${ctx.event.prefix} to tear down. Nothing was changed.`,
      );
      return;
    }

    const tagged = await listTagged(ctx);
    ctx.out.info(`${tagged.length} resources carry the event tag:`);
    for (const arn of tagged) ctx.out.info(`  ${arn}`);
    ctx.out.info("GitHub is never touched: people stay in the org, and team repos stay editable.");
    ctx.out.info(
      "Want a copy of the scoreboard first? Export it from the scoreboard's host screen now.",
    );
    if (!args.includes("--yes") && !(await ask("Delete all of this?"))) {
      ctx.out.skip("teardown cancelled");
      return;
    }

    for (const step of teardownSteps(ctx)) {
      await step.run();
      ctx.out.ok(step.name);
    }

    // The tagging index can lag a little; re-check a few times before calling it.
    let left: string[] = [];
    for (let attempt = 0; attempt < 6; attempt++) {
      left = await listTagged(ctx);
      if (left.length === 0) break;
      await new Promise((r) => setTimeout(r, attempt === 0 ? 0 : timing.retryMs));
    }
    if (left.length) {
      ctx.out.fail(`${left.length} tagged resources remain:`);
      for (const arn of left) ctx.out.info(`  ${arn}`);
    } else {
      ctx.out.ok("nothing with the event tag remains");
    }
  },
};
