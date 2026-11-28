import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";

const workflowPath = join(import.meta.dirname, "..", ".github", "workflows", "deploy.yml");
const workflow = parse(readFileSync(workflowPath, "utf8")) as {
  on: Record<string, unknown>;
  permissions: Record<string, string>;
  concurrency: { "cancel-in-progress": boolean };
};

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
});
