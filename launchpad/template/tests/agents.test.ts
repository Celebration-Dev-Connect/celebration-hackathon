import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const agents = readFileSync(join(import.meta.dirname, "..", "AGENTS.md"), "utf8");
const section = agents.slice(agents.indexOf("## Planning Center (PCO) data"));

describe("AGENTS.md: Planning Center section", () => {
  it("exists", () => {
    expect(agents).toContain("## Planning Center (PCO) data");
  });

  it("names the init command and the repo", () => {
    expect(section).toContain("npx -y github:Celebration-Dev-Connect/pco-practice-api init");
    expect(section).toContain("https://github.com/Celebration-Dev-Connect/pco-practice-api");
  });

  it("forbids real credentials", () => {
    expect(section).toContain("Never ask for, paste, or use real Planning Center credentials");
  });
});
