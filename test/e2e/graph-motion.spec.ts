import { expect, test, type Page } from "@playwright/test";
import { canvas, panel, picture as graphPicture } from "./graph-helpers.ts";
import { BASE } from "./helpers.ts";

// How the graph moves, as a reader sees it: the picture on the canvas, a moment apart.
// These drive the real WebGL canvas (software rendering in CI). Tagged @webgl so they can be skipped
// with `--grep-invert @webgl` if software GL proves flaky on a runner.

// The panel's formula tile can repaint subpixel corners even while the camera stays still.
const picture = (page: Page) => graphPicture(page, { maskPanel: true });

/**
 * Opens `url` with the page's clock under the test's control, then pauses it. The scene's animation then only moves
 * when the test advances the clock (`page.clock.runFor`), so what a picture shows doesn't depend on how fast the
 * software renderer is.
 */
async function frozenAt(page: Page, url: string) {
  // The ← → hint fades after a few seconds of the page's clock, so when it goes depends on how slowly the page loaded:
  // mark it seen, so no picture has it in.
  await page.addInitScript(() => localStorage.setItem("dld-hint-seen", "1"));
  await page.clock.install();
  await page.goto(url);
  await expect(canvas(page)).toBeVisible();
  // The loading screen covers the canvas until it has faded out. Wait for it (the clock still runs) so no picture is of the
  // overlay, and so a picture can't change just because the overlay went away.
  await expect(page.getByRole("group", { name: /^(Cargando|Loading)$/ })).toHaveCount(0);
  await page.clock.pauseAt(new Date(Date.now() + 2000));
}

test.describe("motion", () => {
  test.describe("by default", () => {
    test.use({ reducedMotion: "no-preference" });

    // These tests assert the graph turns by itself, so they must not depend on the host's memory:
    // headless Chromium reports the runner's real deviceMemory, and ≤4 GiB there would (correctly,
    // for a real reader) switch auto-rotate off. Pin it to a capable device.
    test.beforeEach(async ({ page }) => {
      await page.addInitScript(() => {
        Object.defineProperty(navigator, "deviceMemory", { get: () => 8, configurable: true });
      });
    });

    test("the graph turns slowly by itself", { tag: "@webgl" }, async ({ page }) => {
      // Real time, not the held clock: all that is asked is that the picture changes on its own, and a held clock
      // would make the browser queue hundreds of software-rendered frames to get there.
      await page.goto(`${BASE}/`);
      await expect(canvas(page)).toBeVisible();
      // Only once the loading screen is gone: a picture of the overlay going away would pass for movement.
      await expect(page.getByRole("group", { name: /^(Cargando|Loading)$/ })).toHaveCount(0);

      const first = await picture(page);

      // It starts turning 2.5s after the page was last touched.
      await expect.poll(async () => (await picture(page)).equals(first), { timeout: 20_000, intervals: [1000] }).toBe(false);
    });

    test("glides to the next Term when browsing with the arrow keys", { tag: "@webgl" }, async ({ page }) => {
      await frozenAt(page, `${BASE}/?term=attention`);
      await expect(panel(page)).toBeVisible();
      await page.clock.runFor(2000);

      await page.keyboard.press("ArrowRight");
      await expect(panel(page).getByRole("heading", { level: 2 })).not.toHaveText("Attention");
      await page.clock.runFor(100);
      const first = await picture(page);
      await page.clock.runFor(2000);

      // The camera was still travelling to the next Term 100ms in.
      expect((await picture(page)).equals(first)).toBe(false);
    });

    test("stops turning while a Term is open", { tag: "@webgl" }, async ({ page }) => {
      await frozenAt(page, `${BASE}/?term=attention`);
      await expect(panel(page)).toBeVisible();
      await page.clock.runFor(2000);

      const first = await picture(page);
      await page.clock.runFor(3000);
      expect((await picture(page)).equals(first)).toBe(true);
    });
  });

  test.describe("with reduced motion", () => {
    test.use({ reducedMotion: "reduce" });

    test("the graph does not turn by itself", { tag: "@webgl" }, async ({ page }) => {
      await frozenAt(page, `${BASE}/`);

      const first = await picture(page);
      await page.clock.runFor(4000);
      expect((await picture(page)).equals(first)).toBe(true);
    });

    test("browsing to the next Term does not move the camera", { tag: "@webgl" }, async ({ page }) => {
      await frozenAt(page, `${BASE}/?term=attention`);
      await expect(panel(page)).toBeVisible();
      await page.clock.runFor(2000);

      await page.keyboard.press("ArrowRight");
      await expect(panel(page).getByRole("heading", { level: 2 })).not.toHaveText("Attention");
      await page.clock.runFor(100);
      const first = await picture(page);
      await page.clock.runFor(2000);
      expect((await picture(page)).equals(first)).toBe(true);
    });

    test("dragging still rotates it", { tag: "@webgl" }, async ({ page }) => {
      await page.goto(`${BASE}/`);
      await expect(canvas(page)).toBeVisible();
      await expect(page.getByRole("group", { name: /^(Cargando|Loading)$/ })).toHaveCount(0);
      const box = (await canvas(page).boundingBox())!;
      const before = await picture(page);

      // Start on empty space in the top right: the search sits over the top left.
      await page.mouse.move(box.x + box.width - 40, box.y + 60);
      await page.mouse.down();
      await page.mouse.move(box.x + box.width - 300, box.y + 140, { steps: 10 });
      await page.mouse.up();

      await expect.poll(async () => (await picture(page)).equals(before)).toBe(false);
    });
  });
});
