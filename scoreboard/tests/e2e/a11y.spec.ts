// Automated accessibility checks on the phone pages (T078). Contrast is covered per theme by a unit
// test; this catches missing labels, names, and roles.
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { hostApi, PASSCODE } from "./helpers";

test("attendee and host pages have no serious accessibility violations", async ({
  browser,
  page,
}, info) => {
  test.skip(info.project.name !== "phone", "phone only");
  const host = await hostApi(browser);
  const team = await host.team("Angels");

  const check = async (path: string) => {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    const results = await new AxeBuilder({ page }).disableRules(["color-contrast"]).analyze();
    const serious = results.violations.filter(
      (v) => v.impact === "serious" || v.impact === "critical",
    );
    expect(serious.map((v) => `${path}: ${v.id} (${v.nodes.length})`)).toEqual([]);
  };

  await check("/");
  await check(`/teams/${team.slug}`);
  await page.request.post("/api/host/session", { data: { passcode: PASSCODE } });
  for (const tab of ["people", "teams", "score", "challenges", "ceremony", "data"])
    await check(`/host/${tab}`);
  await host.context.close();
});
