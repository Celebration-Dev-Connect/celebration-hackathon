import { mkdirSync, mkdtempSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, sep } from "node:path";
import { describe, expect, it } from "vitest";
import { shouldPublish, stampManifest, syncTemplate } from "../src/commands/publish-template.ts";

describe("publish-template", () => {
  it("leaves organizer-only and generated files out", () => {
    expect(shouldPublish("launchpad")).toBe(true);
    expect(shouldPublish(`starters${sep}node${sep}src${sep}app.ts`)).toBe(true);
    expect(shouldPublish("tests")).toBe(false);
    expect(shouldPublish(`docs${sep}hosts${sep}lost-sheep-answers.md`)).toBe(false);
    expect(shouldPublish(`starters${sep}node${sep}node_modules${sep}x`)).toBe(false);
    expect(shouldPublish(`starters${sep}node${sep}.data${sep}pglite`)).toBe(false);
  });

  it("syncs files (keeping .git) and stamps the manifest", () => {
    const root = mkdtempSync(join(tmpdir(), "pt-"));
    const source = join(root, "source");
    const dest = join(root, "dest");
    mkdirSync(join(source, ".launchpad"), { recursive: true });
    mkdirSync(join(source, "tests"), { recursive: true });
    writeFileSync(join(source, "launchpad"), "#!/bin/sh\n");
    writeFileSync(join(source, "tests", "x.test.ts"), "");
    writeFileSync(
      join(source, ".launchpad", "manifest.json"),
      '{"prefix":"","scoreboardUrl":"","templateVersion":"1"}',
    );
    mkdirSync(join(dest, ".git"), { recursive: true });
    writeFileSync(join(dest, "old-file"), "stale");

    syncTemplate(source, dest);
    stampManifest(dest, "xmas26", "https://sb.example");

    expect(existsSync(join(dest, ".git"))).toBe(true);
    expect(existsSync(join(dest, "old-file"))).toBe(false);
    expect(existsSync(join(dest, "tests"))).toBe(false);
    expect(JSON.parse(readFileSync(join(dest, ".launchpad", "manifest.json"), "utf8"))).toEqual({
      prefix: "xmas26",
      scoreboardUrl: "https://sb.example",
      templateVersion: "1",
    });
  });
});
