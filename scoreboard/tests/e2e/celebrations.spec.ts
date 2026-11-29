// SC-006: celebrations queue (full → banner → toast), never overlap, never replay on reload, and
// hosts can skip.
import { expect, test } from "@playwright/test";
import { hostApi } from "./helpers";

test("celebrations queue in order, never overlap, and can be skipped", async ({
  browser,
}, info) => {
  test.skip(info.project.name !== "projector", "projector only");
  test.setTimeout(90_000);
  const host = await hostApi(browser);
  const [a, b, c] = [await host.team("Alpha"), await host.team("Beta"), await host.team("Gamma")];

  const screen = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  await screen.goto("/screen");
  await screen.getByRole("button", { name: /start the show/i }).click();
  // Let the queue take its starting point before awarding.
  await screen.waitForTimeout(1500);

  // A fresh milestone per run keeps orders predictable: pick one nobody has yet.
  const picker = await (await host.api.get("/api/admin/milestones")).json();
  const open = picker.filter((m: { doneByTeamIds: string[] }) => m.doneByTeamIds.length === 0);
  const [m1, m2] = [open[0].id as string, open[1].id as string];

  await host.award(a.id, m1);
  await host.award(b.id, m1);
  await host.award(c.id, m1);

  const status = screen.getByRole("status");
  let maxAtOnce = 0;
  const seen: string[] = [];
  const deadline = Date.now() + 20_000;
  while (Date.now() < deadline && seen.length < 3) {
    const n = await status.count();
    maxAtOnce = Math.max(maxAtOnce, n);
    if (n === 1) {
      const text = (await status.first().innerText()).replace(/\s+/g, " ");
      const who = [a, b, c].find((t) => text.includes(t.name))?.name;
      if (who && seen.at(-1) !== who) seen.push(who);
    }
    await screen.waitForTimeout(200);
  }
  expect(seen).toEqual([a.name, b.name, c.name]);
  expect(maxAtOnce).toBeLessThanOrEqual(1);
  await expect(status).toHaveCount(0, { timeout: 6_000 });

  // A reload starts from the newest event: nothing replays.
  await screen.reload();
  await screen.waitForTimeout(3_000);
  await expect(status).toHaveCount(0);

  // Skip ends the current celebration early.
  await host.award(a.id, m2);
  await expect(status).toHaveCount(1, { timeout: 4_000 });
  await host.api.post("/api/admin/projector", { data: { action: "skip" } });
  await expect(status).toHaveCount(0, { timeout: 3_000 });

  await host.context.close();
});
