// `invite`: send GitHub org invites to scoreboard people who aren't in the org yet, and write
// each person's GitHub status back (FR-012c). Safe to re-run any time.

import type { Command, Context } from "../lib/context.ts";
import type { GithubStatus, Person } from "../lib/scoreboard.ts";

export async function orgMembership(
  ctx: Context,
  username: string,
): Promise<"member" | "pending" | "none"> {
  const { org } = ctx.event;
  const member = await ctx.clis.gh(["api", `orgs/${org}/members/${username}`, "--silent"]);
  if (member.code === 0) return "member";
  return "none";
}

export async function pendingInvites(ctx: Context): Promise<Set<string>> {
  const result = await ctx.clis.gh([
    "api",
    "--paginate",
    `orgs/${ctx.event.org}/invitations`,
    "--jq",
    ".[].login",
  ]);
  if (result.code !== 0) throw new Error(`Couldn't list org invitations: ${result.stderr.trim()}`);
  return new Set(
    result.stdout
      .split("\n")
      .map((l) => l.trim().toLowerCase())
      .filter(Boolean),
  );
}

async function userId(ctx: Context, username: string): Promise<number | undefined> {
  const result = await ctx.clis.gh(["api", `users/${username}`, "--jq", ".id"]);
  if (result.code !== 0) return undefined;
  const id = Number(result.stdout.trim());
  return Number.isFinite(id) ? id : undefined;
}

export async function inviteOne(
  ctx: Context,
  person: Person,
  pending: Set<string>,
): Promise<GithubStatus> {
  const username = person.githubUsername!.replace(/^@/, "").trim();
  if ((await orgMembership(ctx, username)) === "member") return "in-org";
  if (pending.has(username.toLowerCase())) return "invited";

  const id = await userId(ctx, username);
  if (id === undefined) return "not-found";

  const result = await ctx.clis.gh([
    "api",
    "-X",
    "POST",
    `orgs/${ctx.event.org}/invitations`,
    "-F",
    `invitee_id=${id}`,
    "-f",
    "role=direct_member",
  ]);
  if (result.code !== 0) throw new Error(`invite failed: ${result.stderr.trim()}`);
  pending.add(username.toLowerCase());
  return "invited";
}

export const invite: Command = {
  name: "invite",
  usage: "invite",
  summary: "Send GitHub org invites to scoreboard people",
  async run(ctx) {
    const people = await ctx.scoreboard().people();
    const pending = await pendingInvites(ctx);

    for (const person of people) {
      if (!person.githubUsername) {
        ctx.out.skip(`${person.displayName}: no GitHub username yet`);
        continue;
      }
      try {
        const status = await inviteOne(ctx, person, pending);
        if (status !== person.githubStatus) {
          await ctx.scoreboard().setGithubStatus(person.id, status);
        }
        const label = `${person.displayName} (@${person.githubUsername})`;
        if (status === "in-org") ctx.out.skip(`${label}: already in the org`);
        else if (status === "invited")
          ctx.out.ok(`${label}: invited (they accept from their GitHub email or notifications)`);
        else
          ctx.out.fail(
            `${label}: GitHub has no user with that name. Fix it in the scoreboard and re-run.`,
          );
      } catch (error) {
        ctx.out.fail(`${person.displayName}: ${error instanceof Error ? error.message : error}`);
      }
    }
  },
};
