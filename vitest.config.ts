import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": path.resolve(import.meta.dirname, "src") } },
  test: {
    projects: [
      { extends: true, test: { name: "unit", include: ["tests/unit/**/*.test.ts"] } },
      {
        extends: true,
        test: {
          name: "integration",
          include: ["tests/integration/**/*.test.ts"],
          // Password hashing is slow on purpose, and slower still on a busy machine.
          testTimeout: 30_000,
          globalSetup: "tests/integration/global-setup.ts",
          env: {
            DATABASE_URL: process.env.TEST_DATABASE_URL ?? "postgres://devtrack:devtrack@localhost:5432/devtrack_test",
            JWT_SECRET: "test-secret-that-is-long-enough-for-hs256",
            APP_URL: "http://localhost:3000",
            GOOGLE_CLIENT_ID: "google-id",
            GOOGLE_CLIENT_SECRET: "google-secret",
            GITHUB_CLIENT_ID: "github-id",
            GITHUB_CLIENT_SECRET: "github-secret",
            DEMO: "1",
          },
        },
      },
    ],
  },
});
