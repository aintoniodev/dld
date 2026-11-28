import { defineConfig } from "@playwright/test";

const PORT = Number(process.env.E2E_PORT ?? 4327);
// Set E2E_BASE_URL (e.g. https://aintonio.dev) to run the specs against a deployed origin instead of a local `wrangler dev`.
const REMOTE_ORIGIN = process.env.E2E_BASE_URL;
export const BASE_PATH = "/deeplearningdictionary";
// The specs run over a fixed fixture dictionary, never the real `content/`, so they don't depend on what the Editor has accepted.
const E2E_CONTENT_DIR = "test/fixtures/e2e";

// Seam 2: browser smoke tests against the production build, served by the real Worker (`wrangler dev`)
// under the base path, so the security headers, the base-path mapping and the 404 page are the deployed ones.
export default defineConfig({
  testDir: "test/e2e",
  testMatch: "**/*.spec.ts",
  // The graph's chunk and the software WebGL context take a few seconds on a cold, busy runner.
  expect: { timeout: 15_000 },
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["list"]] : "list",
  use: {
    baseURL: REMOTE_ORIGIN ?? `http://127.0.0.1:${PORT}`,
    trace: "retain-on-failure",
    // The graph turns by itself unless the reader prefers reduced motion. Software WebGL is slow, so specs run without
    // that spin by default (it keeps pages quiet and views still); `graph-motion.spec.ts` turns motion back on.
    reducedMotion: "reduce",
    // The 3D graph needs WebGL: with no GPU in CI, let Chromium fall back to its software renderer (SwiftShader).
    launchOptions: { args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] },
  },
  webServer: REMOTE_ORIGIN
    ? undefined
    : {
        command: `pnpm build && pnpm exec wrangler dev --ip 127.0.0.1 --port ${PORT}`,
        env: { WRANGLER_SEND_METRICS: "false", CI: "1", DLD_CONTENT_DIR: E2E_CONTENT_DIR },
        url: `http://127.0.0.1:${PORT}${BASE_PATH}/`,
        reuseExistingServer: false,
        timeout: 180_000,
      },
});
