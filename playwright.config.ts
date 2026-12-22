import { defineConfig, devices } from "@playwright/test";

/** Runs against a built app: `npm run build` first. It needs an empty database. */
export default defineConfig({
  testDir: "tests/e2e",
  timeout: 60_000,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    ...devices["Desktop Chrome"],
    // Google Chrome is already on GitHub's runners and most computers.
    channel: "chrome",
    baseURL: "http://localhost:3100",
    actionTimeout: 10_000,
    trace: "retain-on-failure",
  },
  webServer: {
    command: "npm start",
    url: "http://localhost:3100/api/health",
    env: {
      DATABASE_URL: process.env.E2E_DATABASE_URL ?? "postgres://devtrack:devtrack@localhost:5432/devtrack_e2e",
      JWT_SECRET: "e2e-secret-that-is-long-enough-for-hs256",
      APP_URL: "http://localhost:3100",
      PORT: "3100",
      DEMO: "1",
    },
  },
});
