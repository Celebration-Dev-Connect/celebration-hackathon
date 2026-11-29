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
    reuseExistingServer: true,
    env: {
      PORT: "3100",
      SCOREBOARD_PASSCODE: "test-passcode",
      THEME: "default",
      // A throwaway Postgres: docker run --rm -p 55432:5432 -e POSTGRES_PASSWORD=pw postgres:17-alpine
      DATABASE_URL:
        process.env.E2E_DATABASE_URL ?? "postgres://postgres:pw@localhost:55432/postgres",
    },
    timeout: 120_000,
  },
});
