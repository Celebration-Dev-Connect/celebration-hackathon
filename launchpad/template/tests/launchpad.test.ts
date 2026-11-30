import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const TEMPLATE = join(import.meta.dirname, "..");
const GIT_ENV = {
  ...process.env,
  GIT_AUTHOR_NAME: "Test",
  GIT_AUTHOR_EMAIL: "test@example.com",
  GIT_COMMITTER_NAME: "Test",
  GIT_COMMITTER_EMAIL: "test@example.com",
};

/** A fresh team repo, as a team gets it from the template (no organizer-only files). */
function freshRepo(): string {
  const dir = mkdtempSync(join(tmpdir(), "launchpad-repo-"));
  cpSync(TEMPLATE, dir, {
    recursive: true,
    filter: (src) => {
      const rel = relative(TEMPLATE, src);
      return (
        !/(^|\/)(node_modules|\.venv|\.data|__pycache__|\.pytest_cache)(\/|$)/.test(rel) &&
        !/^tests(\/|$)/.test(rel)
      );
    },
  });
  git(dir, ["init", "-q"]);
  git(dir, ["add", "-A"]);
  git(dir, ["commit", "-q", "-m", "Initial commit"]);
  return dir;
}

function git(cwd: string, args: string[]) {
  const r = spawnSync("git", args, { cwd, env: GIT_ENV, encoding: "utf8" });
  if (r.status !== 0) throw new Error(`git ${args.join(" ")}: ${r.stderr}`);
  return r.stdout;
}

function launchpad(cwd: string, ...args: string[]) {
  return spawnSync("sh", ["./launchpad", ...args], {
    cwd,
    env: GIT_ENV,
    encoding: "utf8",
    input: "",
  });
}

const manifest = (dir: string) =>
  JSON.parse(readFileSync(join(dir, ".launchpad", "manifest.json"), "utf8")) as Record<
    string,
    string
  >;

describe("./launchpad init (FR-002a)", () => {
  it.each([
    ["node", "npm test", ["package.json", "src/server.ts", "Dockerfile"]],
    ["python", "pytest", ["requirements.txt", "app/main.py", "Dockerfile"]],
    ["byo", ".launchpad/test.sh", ["Dockerfile", "public/index.html", ".launchpad/test.sh"]],
  ])("sets up the %s starter at the repo root and commits it", (starter, testCommand, files) => {
    const dir = freshRepo();
    const result = launchpad(dir, "init", starter);

    expect(result.status, result.stderr).toBe(0);
    for (const f of files) expect(existsSync(join(dir, f)), f).toBe(true);
    expect(existsSync(join(dir, "starters"))).toBe(false);
    expect(manifest(dir)).toMatchObject({ starter, testCommand, templateVersion: "1" });
    // The Launchpad's own files are untouched.
    for (const f of ["launchpad", "AGENTS.md", ".github/workflows/deploy.yml"]) {
      expect(existsSync(join(dir, f)), f).toBe(true);
    }
    expect(git(dir, ["log", "-1", "--format=%s"]).trim()).toBe(`chore: set up ${starter} starter`);
    expect(git(dir, ["status", "--porcelain"]).trim()).toBe("");
  });

  it("keeps the stamped prefix and scoreboard URL", () => {
    const dir = freshRepo();
    const path = join(dir, ".launchpad", "manifest.json");
    const stamped = { prefix: "xmas26", scoreboardUrl: "https://sb.example", templateVersion: "1" };
    spawnSync("sh", ["-c", `printf '%s' '${JSON.stringify(stamped)}' > ${path}`]);
    git(dir, ["commit", "-qam", "stamp"]);

    expect(launchpad(dir, "init", "node").status).toBe(0);
    expect(manifest(dir)).toMatchObject({ prefix: "xmas26", scoreboardUrl: "https://sb.example" });
  });

  it("does nothing the second time", () => {
    const dir = freshRepo();
    launchpad(dir, "init", "byo");
    const head = git(dir, ["rev-parse", "HEAD"]);

    const again = launchpad(dir, "init", "node");
    expect(again.status).toBe(0);
    expect(again.stdout).toContain("already set up with the byo starter");
    expect(git(dir, ["rev-parse", "HEAD"])).toBe(head);
  });

  it("rejects an unknown starter in the ✗ … → … format", () => {
    const dir = freshRepo();
    const result = launchpad(dir, "init", "rust");
    expect(result.status).not.toBe(0);
    expect(result.stderr).toMatch(/^✗ "rust" isn't a starter\.\n→ Pick node, python, or byo\./);
  });
});

describe("./launchpad test", () => {
  it("runs the starter's test command", () => {
    const dir = freshRepo();
    launchpad(dir, "init", "byo");
    const result = launchpad(dir, "test");
    expect(result.status).toBe(0);
    expect(result.stdout).toContain("no tests defined");
  });

  it("asks for init first", () => {
    const result = launchpad(freshRepo(), "test");
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain("Run ./launchpad init first.");
  });
});

describe("./launchpad logs", () => {
  it("prints the team page and explains GitHub member sign-in", () => {
    const dir = freshRepo();
    writeFileSync(
      join(dir, ".launchpad", "manifest.json"),
      JSON.stringify({ prefix: "xmas26", scoreboardUrl: "https://sb.example/" }),
    );
    git(dir, ["remote", "add", "origin", "git@github.com:Org/xmas26-wise-men.git"]);
    const result = launchpad(dir, "logs", "--lines", "50");
    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).toContain("https://sb.example/teams/wise-men");
    expect(result.stdout).toContain("sign in with your DevConnect GitHub account");
  });
});
