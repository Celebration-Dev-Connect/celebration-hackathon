// Start every e2e run from an empty event (the catalog is kept), so tests don't depend on what
// earlier runs left behind.
import { request, type FullConfig } from "@playwright/test";
import { PASSCODE } from "./helpers";

export default async function globalSetup(config: FullConfig) {
  const baseURL = config.projects[0]!.use.baseURL!;
  const api = await request.newContext({ baseURL });
  const login = await api.post("/api/host/session", { data: { passcode: PASSCODE } });
  if (!login.ok()) throw new Error(`e2e host sign-in failed: ${login.status()}`);
  await api.post("/api/admin/ceremony", { data: { action: "reset" } });
  const res = await api.post("/api/admin/reset", { data: { confirm: "RESET" } });
  if (!res.ok()) throw new Error(`e2e reset failed: ${res.status()} ${await res.text()}`);
  await api.patch("/api/admin/settings", { data: { scoringOpen: true, scoringClosesAt: null } });
  await api.dispose();
}
