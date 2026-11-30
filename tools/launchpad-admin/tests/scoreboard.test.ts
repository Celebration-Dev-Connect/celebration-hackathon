import { afterEach, describe, expect, it } from "vitest";
import { createScoreboardClient, ScoreboardError } from "../src/lib/scoreboard.ts";
import { startFakeScoreboard, type FakeScoreboard } from "./fakes/scoreboard.ts";

let fake: FakeScoreboard | undefined;
afterEach(async () => {
  await fake?.close();
  fake = undefined;
});

describe("scoreboard client against the fake scoreboard", () => {
  it("reads people and teams and writes back GitHub status and repo links", async () => {
    fake = await startFakeScoreboard({
      people: [
        {
          id: "p1",
          displayName: "Ana",
          githubUsername: "ana",
          githubStatus: "entered",
          checkedIn: true,
        },
      ],
      teams: [{ id: "t1", slug: "wise-men", name: "Wise Men", memberIds: ["p1"] }],
    });
    const client = createScoreboardClient(fake.url, fake.passcode);

    expect(await client.people()).toHaveLength(1);
    expect((await client.teams())[0]?.slug).toBe("wise-men");

    await client.setGithubStatus("p1", "invited");
    await client.setTeamLaunchpad("t1", { repoUrl: "https://github.com/x/xmas26-wise-men" });

    expect(fake.people[0]?.githubStatus).toBe("invited");
    expect(fake.teams[0]?.repoUrl).toBe("https://github.com/x/xmas26-wise-men");
  });

  it("explains a wrong sync token", async () => {
    fake = await startFakeScoreboard({});
    const client = createScoreboardClient(fake.url, "wrong");
    await expect(client.people()).rejects.toThrow(/rejected the Launchpad sync token/);
  });

  it("refuses to start without a URL or sync token", () => {
    expect(() => createScoreboardClient("", "x")).toThrow(ScoreboardError);
    expect(() => createScoreboardClient("http://x", "")).toThrow(/LAUNCHPAD_SYNC_TOKEN/);
  });
});
