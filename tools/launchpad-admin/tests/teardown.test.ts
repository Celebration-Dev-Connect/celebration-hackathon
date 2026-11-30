import { describe, expect, it } from "vitest";
import { teardown, timing } from "../src/commands/teardown.ts";
import type { Context } from "../src/lib/context.ts";
import { parseEvent } from "../src/lib/event.ts";
import type { ExecResult } from "../src/lib/exec.ts";
import { createReporter } from "../src/lib/output.ts";

timing.retryMs = 0;

const event = parseEvent({
  prefix: "xmas26",
  eventTag: { key: "app", value: "devconnect-hackathon-2026" },
  region: "ca-central-1",
  org: "Org",
  githubOrgId: 1,
  templateRepo: "launchpad-template",
  scoreboardUrl: "",
});

const ok = (data: unknown = {}): ExecResult => ({
  stdout: JSON.stringify(data),
  stderr: "",
  code: 0,
});

/** Fake AWS: tagged resources disappear once terraform destroy runs, unless `leftover` is set. */
function harness({ leftover = false } = {}) {
  const calls = { aws: [] as string[][], gh: [] as string[][], run: [] as string[][] };
  let destroyed = false;
  const ctx: Context = {
    event,
    out: createReporter(() => {}),
    repoRoot: "/repo",
    scoreboard: () => {
      throw new Error("not used");
    },
    clis: {
      gh: async (args) => {
        calls.gh.push(args);
        return ok();
      },
      run: async (cmd, args) => {
        calls.run.push([cmd, ...args]);
        if (args.includes("output")) return ok({ state_bucket: { value: "bucket" } });
        if (args.includes("destroy")) destroyed = true;
        return ok();
      },
      aws: async (args) => {
        calls.aws.push(args);
        const [svc, op] = args;
        if (svc === "resourcegroupstaggingapi") {
          const arns = !destroyed || leftover ? ["arn:aws:rds:x:1:db:launchpad-xmas26-db"] : [];
          return ok({ ResourceTagMappingList: arns.map((ResourceARN) => ({ ResourceARN })) });
        }
        if (svc === "ecs" && op === "list-services") {
          return ok({
            serviceArns: [
              "arn:aws:ecs:x:1:service/launchpad-xmas26/xmas26-demo-mvp",
              "arn:aws:ecs:x:1:service/launchpad-xmas26/other-app",
            ],
          });
        }
        if (svc === "ecr" && op === "describe-repositories") {
          return ok({
            repositories: [{ repositoryName: "xmas26/demo-mvp" }, { repositoryName: "rizn/app" }],
          });
        }
        if (svc === "ssm" && op === "get-parameters-by-path") {
          return ok({
            Parameters: [
              { Name: "/launchpad/xmas26/closed" },
              { Name: "/launchpad/xmas26/demo-mvp/held" },
            ],
          });
        }
        return ok();
      },
    },
  };
  return { ctx, calls };
}

describe("teardown (FR-009a/b/c)", () => {
  it("does nothing without the right confirm word", async () => {
    const { ctx, calls } = harness();
    await teardown.run(ctx, ["--confirm", "wrong", "--yes"]);
    expect(calls.aws).toEqual([]);
    expect(calls.run).toEqual([]);
    expect(ctx.out.failures).toBe(1);
  });

  it("deletes only this event's resources, closes first, destroys last, and never calls GitHub", async () => {
    const { ctx, calls } = harness();
    await teardown.run(ctx, ["--confirm", "xmas26", "--yes"]);

    expect(calls.gh).toEqual([]);
    const ops = calls.aws.map((a) => `${a[0]} ${a[1]}`);
    expect(ops.indexOf("ssm put-parameter")).toBeLessThan(
      ops.indexOf("ecs delete-express-gateway-service"),
    );
    const deletedServices = calls.aws
      .filter((a) => a[1] === "delete-express-gateway-service")
      .map((a) => a[3]);
    expect(deletedServices).toEqual(["arn:aws:ecs:x:1:service/launchpad-xmas26/xmas26-demo-mvp"]);
    const deletedRepos = calls.aws.filter((a) => a[1] === "delete-repository").map((a) => a[3]);
    expect(deletedRepos).toEqual(["xmas26/demo-mvp"]);
    const deletedParams = calls.aws.filter((a) => a[1] === "delete-parameter").map((a) => a[3]);
    expect(deletedParams).toEqual(["/launchpad/xmas26/demo-mvp/held"]);
    expect(calls.run.at(-1)).toContain("destroy");
    expect(ctx.out.failures).toBe(0);
    expect(ctx.out.lines.at(-1)).toContain("nothing with the event tag remains");
  });

  it("fails if anything tagged is left", async () => {
    const { ctx } = harness({ leftover: true });
    await teardown.run(ctx, ["--confirm", "xmas26", "--yes"]);
    expect(ctx.out.failures).toBe(1);
    expect(ctx.out.lines.join("\n")).toContain("launchpad-xmas26-db");
  });
});
