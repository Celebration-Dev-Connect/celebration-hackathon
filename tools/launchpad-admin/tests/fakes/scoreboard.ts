// In-memory stand-in for the scoreboard admin API (contracts/scoreboard-integration.md §1), so
// Launchpad commands can be built and tested before spec 001 ships.

import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import type { GithubStatus, Person, Team } from "../../src/lib/scoreboard.ts";

export interface FakeScoreboard {
  url: string;
  passcode: string;
  people: Person[];
  teams: Team[];
  requests: { method: string; path: string; body?: unknown }[];
  close(): Promise<void>;
}

async function readBody(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(chunk as Buffer);
  const text = Buffer.concat(chunks).toString("utf8");
  return text ? JSON.parse(text) : undefined;
}

function send(res: ServerResponse, status: number, body?: unknown) {
  res.writeHead(status, body === undefined ? {} : { "content-type": "application/json" });
  res.end(body === undefined ? undefined : JSON.stringify(body));
}

export async function startFakeScoreboard(seed: {
  people?: Person[];
  teams?: Team[];
  passcode?: string;
}): Promise<FakeScoreboard> {
  const passcode = seed.passcode ?? "test-passcode";
  const state = {
    people: structuredClone(seed.people ?? []),
    teams: structuredClone(seed.teams ?? []),
    requests: [] as FakeScoreboard["requests"],
  };

  const server: Server = createServer(async (req, res) => {
    const path = new URL(req.url ?? "/", "http://x").pathname;
    const body = req.method === "PATCH" ? await readBody(req) : undefined;
    state.requests.push({ method: req.method ?? "", path, body });

    if (req.headers["x-launchpad-sync-token"] !== passcode)
      return send(res, 401, { error: "unauthorized" });

    if (req.method === "GET" && path === "/api/admin/people") return send(res, 200, state.people);
    if (req.method === "GET" && path === "/api/admin/teams") return send(res, 200, state.teams);

    const personMatch = path.match(/^\/api\/admin\/people\/([^/]+)\/github-status$/);
    if (req.method === "PATCH" && personMatch) {
      const person = state.people.find((p) => p.id === personMatch[1]);
      if (!person) return send(res, 404);
      person.githubStatus = (body as { githubStatus: GithubStatus }).githubStatus;
      return send(res, 204);
    }

    const teamMatch = path.match(/^\/api\/admin\/teams\/([^/]+)\/launchpad$/);
    if (req.method === "PATCH" && teamMatch) {
      const team = state.teams.find((t) => t.id === teamMatch[1]);
      if (!team) return send(res, 404);
      Object.assign(team, body as Partial<Team>);
      return send(res, 204);
    }

    return send(res, 404);
  });

  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;

  return {
    url: `http://127.0.0.1:${port}`,
    passcode,
    get people() {
      return state.people;
    },
    get teams() {
      return state.teams;
    },
    get requests() {
      return state.requests;
    },
    close: () => new Promise((resolve) => server.close(() => resolve())),
  };
}
