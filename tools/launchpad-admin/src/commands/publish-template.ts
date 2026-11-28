// `publish-template`: publish launchpad/template/ as the org's template repo (FR-002, FR-002a).
// Stamps the event prefix and scoreboard URL into .launchpad/manifest.json so they work on a
// laptop with no GitHub variables. Keeps the template repo's history: one commit per publish.

import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, relative, sep } from "node:path";
import type { Command, Context } from "../lib/context.ts";
import { must } from "../lib/exec.ts";

/** Paths in launchpad/template/ that are for organizers, not participants. */
const EXCLUDE = ["tests", "docs/hosts"];
const EXCLUDE_ANYWHERE = new Set([
  "node_modules",
  ".data",
  "coverage",
  "__pycache__",
  ".venv",
  ".DS_Store",
]);

export function shouldPublish(relPath: string): boolean {
  if (!relPath) return true;
  const parts = relPath.split(sep);
  if (parts.some((p) => EXCLUDE_ANYWHERE.has(p))) return false;
  return !EXCLUDE.some((ex) => relPath === ex || relPath.startsWith(ex + sep));
}

export function stampManifest(dir: string, prefix: string, scoreboardUrl: string): void {
  const path = join(dir, ".launchpad", "manifest.json");
  const manifest = JSON.parse(readFileSync(path, "utf8")) as Record<string, unknown>;
  manifest.prefix = prefix;
  manifest.scoreboardUrl = scoreboardUrl;
  writeFileSync(path, JSON.stringify(manifest, null, 2) + "\n");
}

/** Copy the template into `dest`, replacing everything except .git. */
export function syncTemplate(source: string, dest: string): void {
  for (const entry of readdirSync(dest)) {
    if (entry !== ".git") rmSync(join(dest, entry), { recursive: true, force: true });
  }
  cpSync(source, dest, {
    recursive: true,
    filter: (src) => shouldPublish(relative(source, src)),
  });
}

async function git(ctx: Context, cwd: string, args: string[]) {
  return must(ctx.clis.run("git", args, { cwd }), "git", args);
}

export const publishTemplate: Command = {
  name: "publish-template",
  usage: "publish-template",
  summary: "Publish launchpad/template/ as the template repo",
  async run(ctx) {
    const { org, templateRepo, prefix, scoreboardUrl } = ctx.event;
    const full = `${org}/${templateRepo}`;
    const source = join(ctx.repoRoot, "launchpad", "template");
    const work = mkdtempSync(join(tmpdir(), "launchpad-template-"));
    const checkout = join(work, "repo");

    try {
      const exists = (await ctx.clis.gh(["repo", "view", full, "--json", "name"])).code === 0;
      if (exists) {
        await must(ctx.clis.gh(["repo", "clone", full, checkout, "--", "--quiet"]), "gh", [
          "repo",
          "clone",
        ]);
      } else {
        const args = [
          "repo",
          "create",
          full,
          "--public",
          "--description",
          "Launchpad template for DevConnect hackathon team repos",
        ];
        await must(ctx.clis.gh(args), "gh", args);
        ctx.out.ok(`created ${full}`);
        mkdirSync(checkout);
        await git(ctx, work, ["init", "--quiet", "-b", "main", checkout]);
        await git(ctx, checkout, ["remote", "add", "origin", `https://github.com/${full}.git`]);
      }

      syncTemplate(source, checkout);
      stampManifest(checkout, prefix, scoreboardUrl);
      if (!existsSync(join(checkout, "launchpad")))
        throw new Error("template is missing the launchpad command");

      await git(ctx, checkout, ["add", "--all"]);
      const changed =
        (await ctx.clis.run("git", ["diff", "--cached", "--quiet"], { cwd: checkout })).code !== 0;
      if (!changed) {
        ctx.out.skip("template unchanged since the last publish");
      } else {
        const sha = (await git(ctx, ctx.repoRoot, ["rev-parse", "--short", "HEAD"])).stdout.trim();
        await git(ctx, checkout, ["commit", "--quiet", "-m", `chore: publish template ${sha}`]);
        await git(ctx, checkout, ["push", "--quiet", "origin", "HEAD:main"]);
        ctx.out.ok(`published template from ${sha}`);
      }

      const templ = ["api", "-X", "PATCH", `repos/${full}`, "-F", "is_template=true", "--silent"];
      await must(ctx.clis.gh(templ), "gh", templ);
      ctx.out.ok(`${full} is marked as a template repository`);
    } finally {
      rmSync(work, { recursive: true, force: true });
    }
  },
};
