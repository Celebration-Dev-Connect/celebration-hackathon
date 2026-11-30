import { describe, expect, it, vi } from "vitest";
import { createHandler, messageFor } from "../index.mjs";
import { DeniedError } from "../token.mjs";

const TOKEN = "eyJhbGciOiJSUzI1NiJ9.SECRET-TOKEN-BODY.sig";
const env = {
  PREFIX: "xmas26",
  ORG: "Celebration-Dev-Connect",
  ORG_ID: "331682221",
  CLUSTER: "launchpad-xmas26",
  TASK_DEFINITION: "launchpad-xmas26-db-admin",
  SUBNETS: "subnet-a,subnet-b",
  APPS_SG: "sg-apps",
  SECRET_PREFIX: "launchpad/xmas26/",
};

function setup(opts: {
  secret?: boolean;
  exitCodes?: (number | undefined)[];
  verify?: (t: unknown) => Promise<{ slug: string; repository: string; runId: string }>;
}) {
  const lines: string[] = [];
  const statuses = [...(opts.exitCodes ?? [0])];
  let clock = 0;
  const aws = {
    secretExists: vi.fn(async () => opts.secret ?? false),
    runTask: vi.fn(async () => "arn:aws:ecs:ca-central-1:1:task/launchpad-xmas26/abc"),
    describeTask: vi.fn(async () => {
      if (!statuses.length) return { lastStatus: "RUNNING" };
      return { lastStatus: "STOPPED", exitCode: statuses.shift() };
    }),
  };
  const handler = createHandler({
    env,
    aws,
    verify:
      opts.verify ??
      (async (t) => {
        if (t !== TOKEN) throw new DeniedError("bad");
        return {
          slug: "wise-men",
          repository: "Celebration-Dev-Connect/xmas26-wise-men",
          runId: "7",
        };
      }),
    log: (line) => lines.push(line),
    sleep: async (ms) => {
      clock += ms;
    },
    now: () => clock,
  });
  return { handler, aws, lines };
}

describe("db-provisioner handler", () => {
  it("returns exists without running anything when the secret is there", async () => {
    const { handler, aws } = setup({ secret: true });
    await expect(handler({ idToken: TOKEN })).resolves.toEqual({
      status: "exists",
      slug: "wise-men",
      message: "Found your team's database.",
    });
    expect(aws.secretExists).toHaveBeenCalledWith("launchpad/xmas26/wise-men/database-url");
    expect(aws.runTask).not.toHaveBeenCalled();
  });

  it("runs db-admin provision with only the fixed command, whatever else the event carries", async () => {
    const { handler, aws } = setup({});
    const result = await handler({
      idToken: TOKEN,
      slug: "other-team",
      command: ["reset", "other-team"],
      overrides: { containerOverrides: [{ environment: [{ name: "DB_HOST", value: "evil" }] }] },
      taskDefinition: "something-else",
    });
    expect(result.status).toBe("created");
    expect(aws.runTask).toHaveBeenCalledTimes(1);
    expect(aws.runTask).toHaveBeenCalledWith({
      cluster: "launchpad-xmas26",
      taskDefinition: "launchpad-xmas26-db-admin",
      launchType: "FARGATE",
      count: 1,
      startedBy: "db-provisioner",
      networkConfiguration: {
        awsvpcConfiguration: {
          subnets: ["subnet-a", "subnet-b"],
          securityGroups: ["sg-apps"],
          assignPublicIp: "ENABLED",
        },
      },
      overrides: { containerOverrides: [{ name: "db-admin", command: ["provision", "wise-men"] }] },
    });
  });

  it.each([
    [0, "created"],
    [3, "needs-host"],
    [1, "failed"],
    [2, "failed"],
    [undefined, "failed"],
  ] as const)("maps exit %s to %s", async (code, status) => {
    const { handler } = setup({ exitCodes: [code] });
    const result = await handler({ idToken: TOKEN });
    expect(result.status).toBe(status);
    expect(result.message).toBe(messageFor(status, "wise-men"));
  });

  it("fails after 270 s if the task never stops", async () => {
    const { handler, aws } = setup({ exitCodes: [] });
    const result = await handler({ idToken: TOKEN });
    expect(result.status).toBe("failed");
    expect(aws.describeTask.mock.calls.length).toBe(54); // every 5 s for 270 s
  });

  it("reports failed when AWS throws", async () => {
    const { handler, aws } = setup({});
    aws.runTask.mockRejectedValueOnce(new Error("capacity"));
    expect((await handler({ idToken: TOKEN })).status).toBe("failed");
  });

  it.each([{}, { idToken: "forged" }, null, "string", { idToken: 5 }])(
    "denies %j without calling AWS",
    async (event) => {
      const { handler, aws } = setup({});
      await expect(handler(event)).resolves.toEqual({
        status: "denied",
        slug: "",
        message: "This repo can't create a Launchpad database.",
      });
      expect(aws.secretExists).not.toHaveBeenCalled();
      expect(aws.runTask).not.toHaveBeenCalled();
    },
  );

  it("logs slug, repository, run id, and status but never the token", async () => {
    for (const opts of [{}, { secret: true }, { exitCodes: [1] }]) {
      const { handler, lines } = setup(opts);
      await handler({ idToken: TOKEN });
      const all = lines.join("\n");
      expect(all).toContain('"slug":"wise-men"');
      expect(all).toContain("xmas26-wise-men");
      expect(all).toContain('"runId":"7"');
      expect(all).not.toContain("SECRET-TOKEN-BODY");
    }
    const denied = setup({});
    await denied.handler({ idToken: "forged-SECRET-TOKEN-BODY" });
    expect(denied.lines.join("\n")).not.toContain("SECRET-TOKEN-BODY");
  });

  it("uses the exact contract messages", () => {
    expect(messageFor("needs-host", "wise-men")).toBe(
      "Your team's database needs a host to fix it. Ask Chase or Caleb to run `db create wise-men`.",
    );
    expect(messageFor("failed", "x")).toBe(
      "Couldn't create your team's database just now. Run the deploy again, or ask a host.",
    );
  });
});
