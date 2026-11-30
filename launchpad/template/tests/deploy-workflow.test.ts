import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";

const workflowPath = join(import.meta.dirname, "..", ".github", "workflows", "deploy.yml");
const workflow = parse(readFileSync(workflowPath, "utf8")) as {
  on: Record<string, unknown>;
  permissions: Record<string, string>;
  concurrency: { "cancel-in-progress": boolean };
  jobs: { deploy: { steps: { id?: string; run?: string; env?: Record<string, string> }[] } };
};
const databaseStep = workflow.jobs.deploy.steps.find((s) => s.id === "database")!;

describe("team Deploy workflow (contracts/deploy-workflow.md)", () => {
  it("only ever starts by hand: no push or other trigger (FR-006)", () => {
    expect(Object.keys(workflow.on)).toEqual(["workflow_dispatch"]);
  });

  it("uses short-lived OIDC credentials, not keys (FR-003)", () => {
    expect(workflow.permissions["id-token"]).toBe("write");
    expect(readFileSync(workflowPath, "utf8")).not.toMatch(
      /AWS_ACCESS_KEY_ID|aws-secret-access-key/i,
    );
  });

  it("queues deploys instead of cancelling them", () => {
    expect(workflow.concurrency["cancel-in-progress"]).toBe(false);
  });

  it("creates a missing database through the db-provisioner, never by running tasks (FR-013a)", () => {
    const run = databaseStep.run!;
    expect(databaseStep.env?.PROVISIONER).toBe("${{ vars.LAUNCHPAD_DB_PROVISIONER }}");
    expect(run).toContain("Found your team's database.");
    expect(run).toContain("audience=launchpad-db-provision");
    expect(run).toContain("::add-mask::");
    expect(run).toContain('--payload "file://$payload"');
    expect(run).toContain("--cli-read-timeout 300");
    expect(run).not.toMatch(/run-task|create-repos/);
    expect(readFileSync(workflowPath, "utf8")).not.toMatch(/ecs run-task/);
  });

  it("never puts the ID token on a command line", () => {
    expect(databaseStep.run).not.toMatch(/--arg[^\n]*token|idToken: \$|--payload '\{/i);
  });
});
