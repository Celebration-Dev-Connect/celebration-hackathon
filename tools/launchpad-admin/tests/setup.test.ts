import { describe, expect, it } from "vitest";
import { landingZoneVars, orgVariables, syncOrgVariables } from "../src/commands/setup.ts";
import type { Context } from "../src/lib/context.ts";
import { createReporter } from "../src/lib/output.ts";
import type { Clis, ExecResult } from "../src/lib/exec.ts";
import { parseEvent } from "../src/lib/event.ts";

const event = parseEvent({
  prefix: "xmas26",
  eventTag: { key: "app", value: "devconnect-hackathon-2026" },
  region: "ca-central-1",
  org: "Celebration-Dev-Connect",
  githubOrgId: 331682221,
  templateRepo: "launchpad-template",
  scoreboardUrl: "",
});

function ctxWith(gh: (args: string[]) => ExecResult): { ctx: Context; calls: string[][] } {
  const calls: string[][] = [];
  const clis: Clis = {
    gh: async (args) => {
      calls.push(args);
      return gh(args);
    },
    aws: async () => ({ stdout: "", stderr: "", code: 0 }),
    run: async () => ({ stdout: "", stderr: "", code: 0 }),
  };
  const ctx: Context = {
    event,
    clis,
    out: createReporter(() => {}),
    scoreboard: () => {
      throw new Error("not used");
    },
    repoRoot: "/repo",
  };
  return { ctx, calls };
}

describe("setup", () => {
  it("passes event settings to Terraform", () => {
    const { ctx } = ctxWith(() => ({ stdout: "", stderr: "", code: 0 }));
    expect(landingZoneVars(ctx)).toContain(
      '-var=event_tag={key="app",value="devconnect-hackathon-2026"}',
    );
    expect(landingZoneVars(ctx)).toContain("-var=github_org_id=331682221");
  });

  it("only sets org variables that changed (safe to re-run)", async () => {
    const { ctx, calls } = ctxWith((args) =>
      args[1] === "list"
        ? {
            stdout: JSON.stringify([{ name: "LAUNCHPAD_PREFIX", value: "xmas26" }]),
            stderr: "",
            code: 0,
          }
        : { stdout: "", stderr: "", code: 0 },
    );
    const vars = orgVariables(ctx, {
      cluster: "launchpad-xmas26",
      subnets: "subnet-a,subnet-b",
      apps_sg_id: "sg-1",
      task_execution_role_arn: "arn:exec",
      scoreboard_execution_role_arn: "arn:sbexec",
      express_infrastructure_role_arn: "arn:infra",
      team_deploy_role_arn: "arn:deploy",
      db_admin_repo_url: "123.dkr.ecr.ca-central-1.amazonaws.com/launchpad/xmas26/db-admin",
      db_admin_task_definition: "launchpad-xmas26-db-admin",
      db_admin_log_group: "/launchpad/xmas26/db-admin",
      db_provisioner_function: "launchpad-xmas26-db-provisioner",
      paused_repo_url: "123.dkr.ecr.ca-central-1.amazonaws.com/launchpad/xmas26/paused",
      scoreboard_repo_url: "123.dkr.ecr.ca-central-1.amazonaws.com/launchpad/xmas26/scoreboard",
      scoreboard_task_role_arn: "arn:sbtask",
    });
    await syncOrgVariables(ctx, vars);
    const sets = calls.filter((c) => c[1] === "set").map((c) => c[2]);
    expect(sets).not.toContain("LAUNCHPAD_PREFIX");
    expect(sets).toContain("LAUNCHPAD_ROLE_ARN");
    expect(sets).toContain("LAUNCHPAD_DB_PROVISIONER");
    expect(sets).not.toContain("LAUNCHPAD_SCOREBOARD_URL");
    expect(ctx.out.failures).toBe(0);
  });

  it("explains the missing admin:org scope", async () => {
    const { ctx } = ctxWith(() => ({ stdout: "", stderr: 'needs the "admin:org" scope', code: 1 }));
    await expect(syncOrgVariables(ctx, { A: "1" })).rejects.toThrow(/gh auth refresh/);
  });
});

describe("friendlyPasscode", () => {
  it("makes a sayable, typeable passcode", async () => {
    const { friendlyPasscode } = await import("../src/commands/setup.ts");
    expect(friendlyPasscode()).toMatch(/^[a-z]+-[a-z]+-\d{4}$/);
  });
});
