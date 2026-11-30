import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createRepos, createReposFor } from "../src/commands/create-repos.ts";
import { invite } from "../src/commands/invite.ts";
import type { Context } from "../src/lib/context.ts";
import { parseEvent } from "../src/lib/event.ts";
import type { Clis, ExecResult } from "../src/lib/exec.ts";
import { createReporter } from "../src/lib/output.ts";
import { createScoreboardClient } from "../src/lib/scoreboard.ts";
import { startFakeScoreboard, type FakeScoreboard } from "./fakes/scoreboard.ts";

const ok = (stdout = ""): ExecResult => ({ stdout, stderr: "", code: 0 });
const notFound = (): ExecResult => ({ stdout: "", stderr: "HTTP 404: Not Found", code: 1 });

/** A tiny simulated GitHub: users, org members, invitations, repos, collaborators. */
function fakeGitHub() {
  const state = {
    users: new Map<string, number>([
      ["ana", 1],
      ["ben", 2],
      ["cy", 3],
    ]),
    members: new Set<string>(["ana"]),
    invited: new Set<string>(),
    repos: new Set<string>(),
    collaborators: new Map<string, Set<string>>(),
    calls: [] as string[][],
  };
  const gh = async (args: string[]): Promise<ExecResult> => {
    state.calls.push(args);
    const [cmd, ...rest] = args;
    if (cmd === "repo" && rest[0] === "view")
      return state.repos.has(rest[1]!) ? ok("{}") : notFound();
    if (cmd === "repo" && rest[0] === "create") {
      state.repos.add(rest[1]!);
      return ok();
    }
    if (cmd !== "api") return notFound();
    const method = args.includes("-X") ? args[args.indexOf("-X") + 1] : "GET";
    const path = args.find((a) => /^(orgs|users|repos)\//.test(a))!;
    let m: RegExpMatchArray | null;
    if ((m = path.match(/^orgs\/[^/]+\/members\/(.+)$/)))
      return state.members.has(m[1]!) ? ok() : notFound();
    if (path.match(/^orgs\/[^/]+\/invitations$/) && method === "GET")
      return ok([...state.invited].join("\n"));
    if (path.match(/^orgs\/[^/]+\/invitations$/) && method === "POST") {
      const id = Number(args.find((a) => a.startsWith("invitee_id="))!.split("=")[1]);
      const login = [...state.users].find(([, v]) => v === id)![0];
      state.invited.add(login);
      return ok();
    }
    if ((m = path.match(/^users\/(.+)$/))) {
      const id = state.users.get(m[1]!);
      return id === undefined ? notFound() : ok(String(id));
    }
    if ((m = path.match(/^repos\/(.+)\/collaborators\/(.+)$/))) {
      const set = state.collaborators.get(m[1]!) ?? new Set<string>();
      set.add(m[2]!);
      state.collaborators.set(m[1]!, set);
      return ok();
    }
    return notFound();
  };
  return { state, gh };
}

const event = parseEvent({
  prefix: "xmas26",
  eventTag: { key: "app", value: "devconnect-hackathon-2026" },
  region: "ca-central-1",
  org: "Org",
  githubOrgId: 1,
  templateRepo: "launchpad-template",
  scoreboardUrl: "",
});

let sb: FakeScoreboard;
let github: ReturnType<typeof fakeGitHub>;
let ctx: Context;

beforeEach(async () => {
  sb = await startFakeScoreboard({
    people: [
      {
        id: "p1",
        displayName: "Ana",
        githubUsername: "ana",
        githubStatus: "entered",
        checkedIn: true,
        teamId: "t1",
      },
      {
        id: "p2",
        displayName: "Ben",
        githubUsername: "ben",
        githubStatus: "entered",
        checkedIn: true,
        teamId: "t1",
      },
      {
        id: "p3",
        displayName: "Dee",
        githubUsername: "nobody-here",
        githubStatus: "entered",
        checkedIn: true,
        teamId: "t2",
      },
      { id: "p4", displayName: "Eli", githubStatus: "none", checkedIn: true, teamId: "t2" },
    ],
    teams: [
      { id: "t1", slug: "wise-men", name: "Wise Men", memberIds: ["p1", "p2"] },
      { id: "t2", slug: "shepherds", name: "Shepherds", memberIds: ["p3", "p4"] },
    ],
  });
  github = fakeGitHub();
  const clis: Clis = { gh: github.gh, aws: async () => ok(), run: async () => ok() };
  const client = createScoreboardClient(sb.url, sb.passcode);
  ctx = { event, clis, out: createReporter(() => {}), scoreboard: () => client, repoRoot: "/repo" };
});

afterEach(async () => {
  await sb.close();
});

describe("invite", () => {
  it("invites new people, skips members, flags unknown usernames, and writes status back", async () => {
    await invite.run(ctx, []);
    const status = Object.fromEntries(sb.people.map((p) => [p.displayName, p.githubStatus]));
    expect(status).toEqual({ Ana: "in-org", Ben: "invited", Dee: "not-found", Eli: "none" });
    expect(github.state.invited).toEqual(new Set(["ben"]));
    expect(ctx.out.failures).toBe(1); // Dee's unknown username
  });

  it("is safe to re-run: no duplicate invites", async () => {
    await invite.run(ctx, []);
    await invite.run(ctx, []);
    const posts = github.state.calls.filter((c) => c.includes("POST"));
    expect(posts).toHaveLength(1);
  });
});

describe("create-repos", () => {
  it("creates repos from the template, grants push, skips members without GitHub, and writes links", async () => {
    await createRepos.run(ctx, ["--no-db"]);
    expect(github.state.repos).toEqual(new Set(["Org/xmas26-wise-men", "Org/xmas26-shepherds"]));
    const create = github.state.calls.find((c) => c[1] === "create")!;
    expect(create).toContain("--template");
    expect(create).toContain("Org/launchpad-template");
    expect(github.state.collaborators.get("Org/xmas26-wise-men")).toEqual(new Set(["ana", "ben"]));
    expect(sb.teams.map((t) => t.repoUrl)).toEqual([
      "https://github.com/Org/xmas26-wise-men",
      "https://github.com/Org/xmas26-shepherds",
    ]);
    expect(ctx.out.lines.join("\n")).toContain(
      "no GitHub username: pair with a teammate or add one later",
    );
  });

  it("is safe to re-run: no duplicate repos", async () => {
    await createRepos.run(ctx, ["--no-db"]);
    await createRepos.run(ctx, ["--no-db"]);
    expect(github.state.calls.filter((c) => c[1] === "create")).toHaveLength(2);
  });

  it("can target one team and refuses reserved test-* slugs", async () => {
    await createRepos.run(ctx, ["--team", "wise-men", "--no-db"]);
    expect(github.state.repos).toEqual(new Set(["Org/xmas26-wise-men"]));

    sb.teams.push({ id: "t3", slug: "test-abc", name: "Test", memberIds: [] });
    await createRepos.run(ctx, ["--team", "test-abc", "--no-db"]);
    expect(ctx.out.lines.at(-1)).toMatch(/reserved for the smoke test/);
  });

  it("creates each team's database through db-admin (deploys never do)", async () => {
    const calls: string[][] = [];
    const runDb = async (_ctx: Context, args: string[]) => {
      calls.push(args);
      return { exitCode: 0, output: "✓ created" };
    };
    await createReposFor(ctx, sb.teams, sb.people, runDb);
    expect(calls).toEqual([
      ["create", "wise-men"],
      ["create", "shepherds"],
    ]);
  });
});
