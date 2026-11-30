// US9: attendees see standings on their phone and open a team's to-do list.
import { expect, test } from "@playwright/test";
import { hostApi } from "./helpers";

test("standings and a team's to-do list on a phone", async ({ browser, page }, info) => {
  test.skip(info.project.name !== "phone", "phone only");
  const host = await hostApi(browser);
  const team = await host.team("Shepherds");
  await host.award(team.id, "repo-ready").catch(() => undefined);

  await page.goto("/");
  await page.getByRole("link", { name: new RegExp(team.name) }).click();
  await expect(page.getByRole("heading", { name: new RegExp(team.name) })).toBeVisible();
  await expect(page.getByRole("heading", { name: /Still to earn/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: /Done \(1\)/ })).toBeVisible();
  await page.getByRole("button", { name: "Show logs" }).click();
  await expect(page.getByRole("status")).toHaveText("Logs are unavailable right now.");
  await host.context.close();
});
