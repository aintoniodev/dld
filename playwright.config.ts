import { defineConfig } from "@playwright/test";

const PORT = 4327;
export const BASE_PATH = "/deeplearningdictionary";

// Seam 2: browser smoke tests against the production build served under the base path.
export default defineConfig({
  testDir: "test/e2e",
  testMatch: "**/*.spec.ts",
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["list"]] : "list",
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    trace: "retain-on-failure",
  },
  webServer: {
    command: `pnpm build && node scripts/serve-dist.ts ${PORT}`,
    url: `http://127.0.0.1:${PORT}${BASE_PATH}/`,
    reuseExistingServer: false,
    timeout: 180_000,
  },
});
