import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "tests/e2e",
  globalSetup: "./tests/e2e/global-setup.ts",
  timeout: 60_000,
  // One shared scoreboard (one projector, one ceremony): tests run one at a time.
  workers: 1,
  use: { baseURL: "http://localhost:3100", trace: "retain-on-failure" },
  projects: [
    {
      name: "projector",
      use: { ...devices["Desktop Chrome"], viewport: { width: 1920, height: 1080 } },
    },
    { name: "phone", use: { ...devices["Pixel 7"] } },
  ],
  webServer: {
    command: "npm run dev",
    url: "http://localhost:3100/healthz",
    reuseExistingServer: false,
    env: {
      PORT: "3100",
      SCOREBOARD_PASSCODE: "test-passcode",
      SCOREBOARD_AUTH_MODE: "offline",
      THEME: "default",
      DATABASE_URL:
        process.env.E2E_DATABASE_URL ?? "postgres://postgres:scoreboard@127.0.0.1:55433/scoreboard_e2e",
    },
    timeout: 120_000,
  },
});
