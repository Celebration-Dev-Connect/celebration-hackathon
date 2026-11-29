// SC-002: an award on the host phone shows on the projector within 2 seconds.
import { expect, test } from "@playwright/test";

test("an award changes the projector total within 2 s", async ({ browser }, info) => {
  test.skip(info.project.name !== "projector", "runs once, driving both views itself");

  const host = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const api = host.request;
  await api.post("/api/host/session", { data: { passcode: "test-passcode" } });
  const name = `E2E ${Date.now().toString(36)}`;
  const person = await (
    await api.post("/api/admin/people", { data: { displayName: name, checkedIn: true } })
  ).json();
  const team = await (
    await api.post("/api/admin/teams", {
      data: { name, color: "#22c55e", emoji: "🎁", memberIds: [person.id] },
    })
  ).json();
  expect(team.id).toBeTruthy();

  const screen = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  await screen.goto("/screen");
  const row = screen.locator("li", { hasText: name });
  await expect(row).toContainText("0");

  const phone = await host.newPage();
  await phone.goto("/host/score");
  await phone.getByRole("button", { name: new RegExp(name) }).click();
  await phone
    .getByRole("button", { name: /Dev environment ready|dev-env/i })
    .first()
    .click();
  const start = Date.now();
  await phone.getByRole("button", { name: "Award", exact: true }).click();

  await expect(row.locator("span").last()).not.toHaveText("0", { timeout: 2_000 });
  expect(Date.now() - start).toBeLessThan(2_000);
  await host.close();
});
