import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";

const path = join(import.meta.dirname, "..", "..", "..", ".github", "workflows", "teardown.yml");
const wf = parse(readFileSync(path, "utf8")) as {
  on: Record<string, { inputs: Record<string, { required: boolean }> }>;
  jobs: { teardown: { if: string; environment: string } };
};

describe("teardown button (FR-009a)", () => {
  it("only runs when someone presses it, never on a schedule or push", () => {
    expect(Object.keys(wf.on)).toEqual(["workflow_dispatch"]);
    expect(wf.on.workflow_dispatch!.inputs.confirm!.required).toBe(true);
  });

  it("runs only from main in the protected production environment", () => {
    expect(wf.jobs.teardown.if).toBe("github.ref == 'refs/heads/main'");
    expect(wf.jobs.teardown.environment).toBe("production");
  });
});
