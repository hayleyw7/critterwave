import { defineConfig, devices } from "@playwright/test";
import { INTRO_SEEN_KEY } from "./src/game/storage-keys.js";

const port = process.env.CRITTERWAVE_TEST_PORT ?? "3000";
const baseURL = `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL,
    trace: "on-first-retry",
    storageState: { cookies: [], origins: [{ origin: baseURL, localStorage: [{ name: INTRO_SEEN_KEY, value: "1" }] }] },
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: `npm run predev && npx --yes serve . -l tcp://127.0.0.1:${port}`,
    url: baseURL,
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
