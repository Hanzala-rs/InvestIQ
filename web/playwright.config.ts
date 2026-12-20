import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./tests",
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "github" : "list",
  use: { baseURL: "http://localhost:3000", trace: "on-first-retry" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: "pnpm build && pnpm start",
    url: "http://localhost:3000",
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
    // Playwright merges process.env into this, so auth-flow.spec.ts gets DATABASE_URL,
    // EMAIL_SERVER etc. from the shell. Dummy AUTH_SECRET only when none is given.
    env: {
      AUTH_SECRET:
        process.env.AUTH_SECRET ?? "e2e-dummy-secret-not-used-anywhere",
      AUTH_URL: process.env.AUTH_URL ?? "http://localhost:3000",
      // e2e only: lets screenshots show the sector scores state
      SCORES_PUBLIC: "1",
      SCORES_RULE_VERSION: "v1",
    },
  },
});
