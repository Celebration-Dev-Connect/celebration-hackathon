// Client for the scoreboard admin API the Launchpad uses (contracts/scoreboard-integration.md §1).
// The organizer CLI uses a scoped credential, independent of a browser host session.

export type GithubStatus = "none" | "entered" | "invited" | "in-org" | "not-found";

export interface Person {
  id: string;
  displayName: string;
  githubUsername?: string;
  githubStatus: GithubStatus;
  checkedIn: boolean;
  teamId?: string;
}

export interface Team {
  id: string;
  slug: string;
  name: string;
  memberIds: string[];
  repoUrl?: string;
  appUrl?: string;
}

export class ScoreboardError extends Error {}

export interface ScoreboardClient {
  people(): Promise<Person[]>;
  teams(): Promise<Team[]>;
  setGithubStatus(personId: string, githubStatus: GithubStatus): Promise<void>;
  setTeamLaunchpad(teamId: string, fields: { repoUrl?: string; appUrl?: string }): Promise<void>;
}

export function createScoreboardClient(
  baseUrl: string,
  token: string | undefined = process.env.LAUNCHPAD_SYNC_TOKEN,
  fetchImpl: typeof fetch = fetch,
): ScoreboardClient {
  if (!baseUrl) throw new ScoreboardError("scoreboardUrl is empty in event.json");
  if (!token) throw new ScoreboardError("Set LAUNCHPAD_SYNC_TOKEN to the scoreboard sync token");
  const root = baseUrl.replace(/\/+$/, "") + "/api/admin";

  async function call(method: string, path: string, body?: unknown): Promise<unknown> {
    const res = await fetchImpl(root + path, {
      method,
      redirect: "error",
      headers: {
        "x-launchpad-sync-token": token!,
        ...(body === undefined ? {} : { "content-type": "application/json" }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (res.status === 401)
      throw new ScoreboardError("The scoreboard rejected the Launchpad sync token");
    if (!res.ok)
      throw new ScoreboardError(`Scoreboard ${method} ${path} failed: HTTP ${res.status}`);
    return res.status === 204 ? undefined : res.json();
  }

  return {
    people: () => call("GET", "/people") as Promise<Person[]>,
    teams: () => call("GET", "/teams") as Promise<Team[]>,
    setGithubStatus: async (id, githubStatus) => {
      await call("PATCH", `/people/${encodeURIComponent(id)}/github-status`, { githubStatus });
    },
    setTeamLaunchpad: async (id, fields) => {
      await call("PATCH", `/teams/${encodeURIComponent(id)}/launchpad`, fields);
    },
  };
}
