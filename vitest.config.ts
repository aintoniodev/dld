import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // Playwright specs (test/e2e) run through `pnpm test:e2e`, never through Vitest.
    include: ["test/**/*.test.ts"],
    exclude: ["test/e2e/**", "node_modules/**"],
  },
});
