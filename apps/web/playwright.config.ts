import { randomBytes } from "node:crypto";
import { fileURLToPath } from "node:url";

import { defineConfig, devices } from "@playwright/test";

// Not the ports of "pnpm dev" or "pnpm start", so that those can keep running.
const PORT = "4273";
const WEB_PORT = "4274";

// Made up for each run. Playwright loads this file again in its workers, which get the same values
// from the environment.
process.env.E2E_TOKEN ??= randomBytes(32).toString("hex");
process.env.E2E_ADMIN_EMAIL ??= "admin@example.com";
process.env.E2E_ADMIN_PASSWORD ??= randomBytes(16).toString("hex");

/** Needs a finished build and Postgres. See "Checks" in the README. */
export default defineConfig({
  testDir: "./e2e",
  outputDir: "./test-results",
  forbidOnly: Boolean(process.env.CI),
  timeout: 120_000,
  reporter: "list",
  use: {
    ...devices["Desktop Chrome"],
    baseURL: `http://localhost:${PORT}`,
    // Uses the installed Chrome, so there is no browser to download.
    channel: "chrome",
    actionTimeout: 15_000,
    trace: "retain-on-failure",
  },
  webServer: {
    command: "node_modules/.bin/tsx test/e2e-server.ts",
    cwd: fileURLToPath(new URL("../api", import.meta.url)),
    url: `http://localhost:${PORT}/en/`,
    env: { E2E_PORT: PORT, E2E_WEB_PORT: WEB_PORT },
    reuseExistingServer: false,
    // Time to delete its database.
    gracefulShutdown: { signal: "SIGTERM", timeout: 15_000 },
  },
});
