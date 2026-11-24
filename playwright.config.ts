import { defineConfig } from "@playwright/test";

const PORT = Number(process.env.E2E_PORT ?? 4327);
export const BASE_PATH = "/deeplearningdictionary";

// Seam 2: browser smoke tests against the production build, served by the real Worker (`wrangler dev`)
// under the base path, so the security headers, the base-path mapping and the 404 page are the deployed ones.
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
    command: `pnpm build && pnpm exec wrangler dev --ip 127.0.0.1 --port ${PORT}`,
    env: { WRANGLER_SEND_METRICS: "false", CI: "1" },
    url: `http://127.0.0.1:${PORT}${BASE_PATH}/`,
    reuseExistingServer: false,
    timeout: 180_000,
  },
});
