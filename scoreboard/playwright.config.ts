import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 60_000,
  use: { baseURL: "http://localhost:3100", trace: "retain-on-failure" },
  projects: [
    { name: "projector", use: { ...devices["Desktop Chrome"], viewport: { width: 1920, height: 1080 } } },
    { name: "phone", use: { ...devices["iPhone 15"] } },
  ],
  webServer: {
    command: "npm run dev",
    url: "http://localhost:3100/healthz",
    reuseExistingServer: true,
    env: { PORT: "3100", SCOREBOARD_PASSCODE: "test-passcode", THEME: "default" },
    timeout: 120_000,
  },
});
