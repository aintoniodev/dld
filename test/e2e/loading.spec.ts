import { expect, test, type Page } from "@playwright/test";
import { canvas } from "./graph-helpers.ts";
import { BASE } from "./helpers.ts";

// The loading screen covers the page until the graph is ready. To see it, hold the graph data back, then let it through.

const LANGUAGES = [
  { code: "es", path: "", words: ["Words", "for", "the", "Singularity"], tagline: "La singularidad empieza por saber nombrarla", loading: "Cargando" },
  { code: "en", path: "/en", words: ["Words", "for", "the", "Singularity"], tagline: "The singularity starts with naming it", loading: "Loading" },
] as const;

async function holdGraphData(page: Page, code: string) {
  let release = () => {};
  const gate = new Promise<void>((resolve) => (release = resolve));
  await page.route(`**${BASE}/data/${code}.json`, async (route) => {
    await gate;
    await route.continue();
  });
  return release;
}

const screen = (page: Page, loading: string) => page.getByRole("group", { name: loading, exact: true });

for (const lang of LANGUAGES) {
  test.describe(`${lang.code}: loading screen`, () => {
    test("shows the title and a progress bar until the graph is ready, then goes away", async ({ page }) => {
      const release = await holdGraphData(page, lang.code);
      await page.goto(`${BASE}${lang.path}/`);

      const loading = screen(page, lang.loading);
      await expect(loading).toBeVisible();
      for (const word of lang.words) await expect(loading.getByText(word, { exact: true })).toBeVisible();
      await expect(loading.getByText(lang.tagline)).toBeVisible();
      const bar = loading.getByRole("progressbar");
      await expect(bar).toBeVisible();
      const before = await bar.evaluate((el) => (el as HTMLProgressElement).value);
      expect(before).toBeLessThan(1);
      await expect(canvas(page)).toHaveCount(0);

      release();

      await expect(canvas(page)).toBeVisible();
      await expect(loading).toHaveCount(0);
    });

    test("goes away too when the graph data can't be loaded", async ({ page }) => {
      await page.route(`**${BASE}/data/${lang.code}.json`, (route) => route.abort());
      await page.goto(`${BASE}${lang.path}/`);

      await expect(screen(page, lang.loading)).toHaveCount(0);
      await expect(page.getByRole("article").first()).toBeVisible();
    });
  });
}

test.describe("loading screen motion", () => {
  /** How many animations are running on (or have run on) the loading screen: the title's words, when they are revealed. */
  const animations = (page: Page, loading: string) => screen(page, loading).evaluate((el) => el.getAnimations({ subtree: true }).length);

  test.describe("reduced motion", () => {
    test.use({ reducedMotion: "reduce" });

    test("shows no animation", async ({ page }) => {
      const release = await holdGraphData(page, "es");
      await page.goto(`${BASE}/`);
      await expect(screen(page, "Cargando")).toBeVisible();
      expect(await animations(page, "Cargando")).toBe(0);
      release();
      await expect(screen(page, "Cargando")).toHaveCount(0);
    });
  });

  test.describe("no preference", () => {
    test.use({ reducedMotion: "no-preference" });

    test("reveals the title word by word", async ({ page }) => {
      const release = await holdGraphData(page, "es");
      await page.goto(`${BASE}/`);
      await expect(screen(page, "Cargando")).toBeVisible();
      expect(await animations(page, "Cargando")).toBeGreaterThan(0);
      release();
      await expect(screen(page, "Cargando")).toHaveCount(0);
    });
  });
});
