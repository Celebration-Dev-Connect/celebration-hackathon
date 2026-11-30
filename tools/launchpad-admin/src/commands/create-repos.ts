// `create-repos [--team <slug>]`: create each team's repo from the template, give members push
// access, and write the repo link back to the scoreboard (FR-012, 012a, 012d). Safe to re-run.

import type { Command, Context } from "../lib/context.ts";
import { assertSlug, names } from "../lib/naming.ts";
import type { Person, Team } from "../lib/scoreboard.ts";
import type { DbRunResult } from "./db.ts";

export const NO_GITHUB_NOTE = "no GitHub username: pair with a teammate or add one later";

export function parseTeamFlag(args: string[]): string | undefined {
  const i = args.indexOf("--team");
  if (i === -1) return undefined;
  const slug = args[i + 1];
  if (!slug) throw new Error("--team needs a team slug, e.g. --team wise-men");
  return slug;
}

export async function ensureRepo(
  ctx: Context,
  team: Team,
): Promise<{ url: string; created: boolean }> {
  const { org, prefix, templateRepo } = ctx.event;
  const repo = `${org}/${names(prefix, team.slug).repo}`;
  const url = `https://github.com/${repo}`;
  if ((await ctx.clis.gh(["repo", "view", repo, "--json", "name"])).code === 0) {
    return { url, created: false };
  }
  const args = [
    "repo",
    "create",
    repo,
    "--template",
    `${org}/${templateRepo}`,
    "--public",
    "--description",
    `Hackathon team repo: ${team.name}`,
  ];
  const result = await ctx.clis.gh(args);
  if (result.code !== 0) throw new Error(`couldn't create ${repo}: ${result.stderr.trim()}`);
  return { url, created: true };
}

export async function grantPush(ctx: Context, team: Team, person: Person): Promise<void> {
  const repo = `${ctx.event.org}/${names(ctx.event.prefix, team.slug).repo}`;
  const username = person.githubUsername!.replace(/^@/, "").trim();
  const result = await ctx.clis.gh([
    "api",
    "-X",
    "PUT",
    `repos/${repo}/collaborators/${username}`,
    "-f",
    "permission=push",
    "--silent",
  ]);
  if (result.code !== 0) throw new Error(`couldn't add @${username}: ${result.stderr.trim()}`);
}

export type DbRunner = (ctx: Context, args: string[]) => Promise<DbRunResult>;

export async function createReposFor(
  ctx: Context,
  teams: Team[],
  people: Person[],
  runDb?: DbRunner,
): Promise<void> {
  const byId = new Map(people.map((p) => [p.id, p]));
  for (const team of teams) {
    const label = `${team.name} (${team.slug})`;
    try {
      assertSlug(team.slug);
      const { url, created } = await ensureRepo(ctx, team);
      if (created) ctx.out.ok(`${label}: created ${url}`);
      else ctx.out.skip(`${label}: repo already exists`);

      for (const id of team.memberIds) {
        const person = byId.get(id);
        if (!person) continue;
        if (!person.githubUsername) {
          ctx.out.skip(`${label}: ${person.displayName}: ${NO_GITHUB_NOTE}`);
          continue;
        }
        await grantPush(ctx, team, person);
        const note =
          person.githubStatus === "in-org" ? "" : " (not in the org yet: run `invite` too)";
        ctx.out.ok(`${label}: @${person.githubUsername} can push${note}`);
      }

      // Creating it here is optional: a team's first deploy creates it through the db-provisioner
      // (FR-013a). Doing it up front just makes that first deploy a little quicker.
      if (runDb) {
        const { exitCode, output } = await runDb(ctx, ["create", team.slug]);
        if (exitCode === 0) ctx.out.ok(`${label}: database ready (${output.split("\n").at(-1)})`);
        else ctx.out.fail(`${label}: database setup failed: ${output}`);
      }

      if (team.repoUrl !== url) {
        await ctx.scoreboard().setTeamLaunchpad(team.id, { repoUrl: url });
      }
    } catch (error) {
      ctx.out.fail(`${label}: ${error instanceof Error ? error.message : error}`);
    }
  }
}

export const createRepos: Command = {
  name: "create-repos",
  usage: "create-repos [--team <slug>] [--no-db]  (--no-db: let the first deploy create it)",
  summary: "Create team repos from the scoreboard's teams",
  async run(ctx, args) {
    const only = parseTeamFlag(args);
    const [teams, people] = await Promise.all([
      ctx.scoreboard().teams(),
      ctx.scoreboard().people(),
    ]);
    const chosen = only ? teams.filter((t) => t.slug === only) : teams;
    if (only && chosen.length === 0) {
      ctx.out.fail(`No team with slug "${only}" in the scoreboard.`);
      return;
    }
    if (chosen.length === 0) {
      ctx.out.skip("No teams in the scoreboard yet.");
      return;
    }
    const { runDbAdmin } = await import("./db.ts");
    await createReposFor(ctx, chosen, people, args.includes("--no-db") ? undefined : runDbAdmin);
  },
};
