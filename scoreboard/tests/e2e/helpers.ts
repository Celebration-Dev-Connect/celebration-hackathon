import type { APIRequestContext, Browser } from "@playwright/test";

export const PASSCODE = "test-passcode";

/** A signed-in host API context plus helpers to make people, teams, and awards. */
export async function hostApi(browser: Browser) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const api: APIRequestContext = context.request;
  await api.post("/api/host/session", { data: { passcode: PASSCODE } });
  const tag = Date.now().toString(36).slice(-5);
  async function team(name: string) {
    const person = await (
      await api.post("/api/admin/people", { data: { displayName: `${name} P`, checkedIn: true } })
    ).json();
    return (
      await api.post("/api/admin/teams", {
        data: { name: `${name} ${tag}`, color: "#22c55e", emoji: "🎁", memberIds: [person.id] },
      })
    ).json() as Promise<{ id: string; name: string; slug: string }>;
  }
  async function award(teamId: string, milestoneId: string) {
    const res = await api.post("/api/admin/awards", { data: { teamId, milestoneId } });
    if (!res.ok()) throw new Error(`award failed: ${res.status()} ${await res.text()}`);
    return res.json() as Promise<{ id: number; points: number; order: number }>;
  }
  return { context, api, team, award, tag };
}
