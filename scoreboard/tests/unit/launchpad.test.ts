// The Launchpad panel's AWS logic with fake clients (no AWS needed).
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { panelAction, team } from "@/server/db/schema";
import { Launchpad, type LaunchpadAws, type LaunchpadSettings } from "@/server/services/launchpad";
import { testDb } from "../helpers/db";

const settings: LaunchpadSettings = {
  prefix: "xmas26",
  cluster: "launchpad-xmas26",
  region: "ca-central-1",
  pausedImage: "repo/paused:latest",
  dbAdminTask: "launchpad-xmas26-db-admin",
  subnets: ["subnet-a"],
  appsSg: "sg-1",
};

/** A tiny fake of the three AWS APIs the panel uses, recording every call. */
function fakeAws() {
  const params = new Map<string, string>([
    ["/launchpad/xmas26/wise-men/last-image", "repo/wise-men:abc"],
  ]);
  const images = new Map<string, string>([["xmas26-wise-men", "repo/wise-men:abc"]]);
  const calls: { name: string; input: Record<string, unknown> }[] = [];
  const arn = (s: string) => `arn:aws:ecs:ca-central-1:1:service/launchpad-xmas26/${s}`;
  const handlers: Record<string, (input: Record<string, unknown>) => unknown> = {
    ListServicesCommand: () => ({
      serviceArns: [arn("xmas26-wise-men"), arn("xmas26-scoreboard")],
    }),
    DescribeServicesCommand: (i) => ({
      services: (i.services as string[])
        .filter((s) => images.has(s))
        .map((s) => ({
          serviceName: s,
          serviceArn: arn(s),
          runningCount: 1,
          desiredCount: 1,
          deployments: [{ createdAt: new Date("2026-12-12T11:00:00Z"), rolloutState: "COMPLETED" }],
        })),
    }),
    DescribeExpressGatewayServiceCommand: (i) => {
      const name = String(i.serviceArn).split("/").at(-1)!;
      return {
        service: {
          activeConfigurations: [
            {
              primaryContainer: {
                image: images.get(name),
                containerPort: 8080,
                secrets: [{ name: "DATABASE_URL" }],
              },
              ingressPaths: [{ endpoint: "wise.example.on.aws" }],
            },
          ],
        },
      };
    },
    UpdateExpressGatewayServiceCommand: (i) => {
      const name = String(i.serviceArn).split("/").at(-1)!;
      images.set(name, (i.primaryContainer as { image: string }).image);
      return {};
    },
    UpdateServiceCommand: () => ({}),
    GetParameterCommand: (i) => {
      const v = params.get(String(i.Name));
      if (v === undefined)
        throw Object.assign(new Error("not found"), { name: "ParameterNotFound" });
      return { Parameter: { Value: v } };
    },
    PutParameterCommand: (i) => {
      params.set(String(i.Name), String(i.Value));
      return {};
    },
    RunTaskCommand: () => ({ tasks: [{ taskArn: "task-1" }] }),
    DescribeTasksCommand: () => ({
      tasks: [{ lastStatus: "STOPPED", containers: [{ exitCode: 0 }] }],
    }),
    FilterLogEventsCommand: (i) => {
      if (i.logGroupName !== "/launchpad/xmas26/wise-men")
        throw Object.assign(new Error("nope"), { name: "ResourceNotFoundException" });
      return {
        events: [
          { timestamp: Date.parse("2026-12-12T11:00:01Z"), message: "listening on 8080" },
          { timestamp: Date.parse("2026-12-12T11:00:02Z"), message: "db postgres://u:pw@h/db ok" },
        ],
      };
    },
  };
  const client = {
    send: async (command: never) => {
      const c = command as { constructor: { name: string }; input: Record<string, unknown> };
      calls.push({ name: c.constructor.name, input: c.input });
      const h = handlers[c.constructor.name];
      if (!h) throw new Error(`unexpected ${c.constructor.name}`);
      return h(c.input);
    },
  };
  const aws: LaunchpadAws = { ecs: client, ssm: client, logs: client };
  return { aws, calls, params, images };
}

let ctx: Awaited<ReturnType<typeof testDb>>;
beforeEach(async () => {
  ctx = await testDb();
  await ctx.db
    .insert(team)
    .values({ name: "Wise Men", slug: "wise-men", color: "#123456", emoji: "⭐" });
});
afterEach(async () => {
  await ctx.close();
});

describe("Launchpad panel service (US10)", () => {
  it("is unavailable without settings, and refuses actions", async () => {
    const lp = new Launchpad(ctx.db, undefined);
    expect(lp.available).toBe(false);
    await expect(lp.listApps()).rejects.toThrow(/unavailable/);
  });

  it("lists team apps (not the scoreboard) with URL, health, and last deploy", async () => {
    const { aws } = fakeAws();
    const apps = await new Launchpad(ctx.db, settings, aws).listApps();
    expect(apps).toHaveLength(1);
    expect(apps[0]).toMatchObject({
      slug: "wise-men",
      url: "https://wise.example.on.aws/",
      healthy: true,
      status: "up",
      held: false,
      lastDeployAt: "2026-12-12T11:00:00.000Z",
    });
  });

  it("takes an app offline with the paused image, then brings back the last image", async () => {
    const fake = fakeAws();
    const lp = new Launchpad(ctx.db, settings, fake.aws);
    await lp.run("wise-men", "take-offline");
    expect(fake.params.get("/launchpad/xmas26/wise-men/held")).toBe("true");
    expect(fake.images.get("xmas26-wise-men")).toBe("repo/paused:latest");
    const update = fake.calls.find((c) => c.name === "UpdateExpressGatewayServiceCommand")!;
    // Keeps the rest of the container (env and secrets), only the image changes.
    expect(update.input.primaryContainer).toMatchObject({
      containerPort: 8080,
      secrets: [{ name: "DATABASE_URL" }],
    });
    expect((await lp.app("wise-men")).status).toBe("offline");

    await lp.run("wise-men", "bring-back");
    expect(fake.images.get("xmas26-wise-men")).toBe("repo/wise-men:abc");
    expect(fake.params.get("/launchpad/xmas26/wise-men/held")).toBe("false");
  });

  it("resets a database with db-admin, then restarts the app, and records the action", async () => {
    const fake = fakeAws();
    const lp = new Launchpad(ctx.db, settings, fake.aws);
    lp.pollMs = 1;
    await lp.run("wise-men", "reset-database");
    const run = fake.calls.find((c) => c.name === "RunTaskCommand")!;
    expect(run.input).toMatchObject({
      taskDefinition: "launchpad-xmas26-db-admin",
      overrides: { containerOverrides: [{ name: "db-admin", command: ["reset", "wise-men"] }] },
    });
    const names = fake.calls.map((c) => c.name);
    expect(names.indexOf("UpdateServiceCommand")).toBeGreaterThan(
      names.indexOf("DescribeTasksCommand"),
    );
    const log = await ctx.db.select().from(panelAction);
    expect(log).toMatchObject([{ action: "reset-database", result: "ok" }]);
  });

  it("records failures, e.g. bring-back with no previous deploy", async () => {
    const fake = fakeAws();
    fake.params.delete("/launchpad/xmas26/wise-men/last-image");
    const lp = new Launchpad(ctx.db, settings, fake.aws);
    await expect(lp.run("wise-men", "bring-back")).rejects.toThrow(/No previous deploy/);
    expect(await ctx.db.select().from(panelAction)).toMatchObject([
      { action: "bring-back", result: "No previous deploy to bring back." },
    ]);
  });

  it("serves redacted logs, and nothing before the first deploy", async () => {
    const { aws } = fakeAws();
    const lp = new Launchpad(ctx.db, settings, aws);
    expect(await lp.logs("wise-men", 200)).toEqual([
      "11:00:01 listening on 8080",
      "11:00:02 db postgres://***@h/db ok",
    ]);
    expect(await lp.logs("nobody", 200)).toBeUndefined();
  });
});
