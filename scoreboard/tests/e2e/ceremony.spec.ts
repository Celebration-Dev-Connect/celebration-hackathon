// The projector shows the ceremony build-up, then the winner; a door prize revealed alone shuffles
// names and lands on the winner (US7).
import { expect, test } from "@playwright/test";
import { hostApi } from "./helpers";

test("ceremony and a mid-day door prize appear on the projector", async ({ browser }, info) => {
  test.skip(info.project.name !== "projector", "projector only");
  test.setTimeout(90_000);
  const host = await hostApi(browser);
  const api = host.api;
  await api.post("/api/admin/ceremony", { data: { action: "reset" } });
  await api.post("/api/admin/winners/door-prize/unreveal");
  const team = await host.team("Magi");
  await api.put("/api/admin/winners/judges-pick", {
    data: { teamId: team.id, note: "Lovely demo" },
  });

  const screen = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  await screen.goto("/screen");
  await screen.getByRole("button", { name: /start the show/i }).click();

  // Door prize revealed on its own (FR-022a).
  const drawn = await api.post("/api/admin/winners/door-prize/draw");
  expect(drawn.ok(), await drawn.text()).toBe(true);
  const draw = await drawn.json();
  const people = await (await api.get("/api/admin/people")).json();
  const winner = people.find((p: { id: string }) => p.id === draw.personId).displayName;
  await api.post("/api/admin/winners/door-prize/reveal");
  await expect(screen.getByText(winner, { exact: true })).toBeVisible({ timeout: 8_000 });
  await api.post("/api/admin/winners/door-prize/unreveal");

  // The ceremony: build-up, then the winner.
  await api.post("/api/admin/ceremony", { data: { action: "start" } });
  const hostView = await (await api.get("/api/admin/winners")).json();
  const judgesStep = hostView.steps.findIndex(
    (s: { categoryId: string; phase: string }) =>
      s.categoryId === "judges-pick" && s.phase === "buildup",
  );
  for (let i = 0; i < judgesStep; i++)
    await api.post("/api/admin/ceremony", { data: { action: "next" } });
  await expect(screen.getByText(/judges' pick|magi's choice/i)).toBeVisible({ timeout: 4_000 });
  await expect(screen.getByText("Lovely demo")).toHaveCount(0);
  await api.post("/api/admin/ceremony", { data: { action: "next" } });
  await expect(screen.getByText("Lovely demo")).toBeVisible({ timeout: 4_000 });
  await expect(screen.getByText(team.name).first()).toBeVisible();

  await api.post("/api/admin/ceremony", { data: { action: "reset" } });
  await host.context.close();
});
