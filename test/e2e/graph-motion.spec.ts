import { expect, test } from "@playwright/test";
import { canvas, panel, picture } from "./graph-helpers.ts";
import { BASE } from "./helpers.ts";

// How the graph moves, as a reader sees it: the picture on the canvas, a moment apart.
// These drive the real WebGL canvas (software rendering in CI). Tagged @webgl so they can be skipped
// with `--grep-invert @webgl` if software GL proves flaky on a runner.

test.describe("motion", () => {
  test.describe("by default", () => {
    test.use({ reducedMotion: "no-preference" });

    test("the graph turns slowly by itself", { tag: "@webgl" }, async ({ page }) => {
      await page.goto(`${BASE}/`);
      await expect(canvas(page)).toBeVisible();

      const first = await picture(page);
      await expect.poll(async () => (await picture(page)).equals(first), { timeout: 8_000 }).toBe(false);
    });

    test("glides to the next Term when browsing with the arrow keys", { tag: "@webgl" }, async ({ page }) => {
      await page.goto(`${BASE}/?term=attention`);
      await expect(panel(page)).toBeVisible();
      await page.waitForTimeout(1500);

      await page.keyboard.press("ArrowRight");
      await expect(panel(page).getByRole("heading", { level: 2 })).not.toHaveText("Attention");
      const first = await picture(page);
      await page.waitForTimeout(1500);
      // The camera was still travelling to the next Term when the first picture was taken.
      expect((await picture(page)).equals(first)).toBe(false);
    });

    test("stops turning while a Term is open", { tag: "@webgl" }, async ({ page }) => {
      await page.goto(`${BASE}/?term=attention`);
      await expect(panel(page)).toBeVisible();
      // Let the camera finish travelling to the Term, then it should hold still.
      await page.waitForTimeout(1500);

      const first = await picture(page);
      await page.waitForTimeout(1000);
      expect((await picture(page)).equals(first)).toBe(true);
    });
  });

  test.describe("with reduced motion", () => {
    test.use({ reducedMotion: "reduce" });

    test("the graph does not turn by itself", { tag: "@webgl" }, async ({ page }) => {
      await page.goto(`${BASE}/`);
      await expect(canvas(page)).toBeVisible();
      await page.waitForTimeout(500);

      const first = await picture(page);
      await page.waitForTimeout(3500);
      expect((await picture(page)).equals(first)).toBe(true);
    });

    test("browsing to the next Term does not move the camera", { tag: "@webgl" }, async ({ page }) => {
      await page.goto(`${BASE}/?term=attention`);
      await expect(panel(page)).toBeVisible();
      await page.waitForTimeout(1500);

      await page.keyboard.press("ArrowRight");
      await expect(panel(page).getByRole("heading", { level: 2 })).not.toHaveText("Attention");
      await page.waitForTimeout(150);
      const first = await picture(page);
      await page.waitForTimeout(250);
      expect((await picture(page)).equals(first)).toBe(true);
    });

    test("dragging still rotates it", { tag: "@webgl" }, async ({ page }) => {
      await page.goto(`${BASE}/`);
      await expect(canvas(page)).toBeVisible();
      const box = (await canvas(page).boundingBox())!;
      const before = await picture(page);

      await page.mouse.move(box.x + 40, box.y + 60);
      await page.mouse.down();
      await page.mouse.move(box.x + 300, box.y + 140, { steps: 10 });
      await page.mouse.up();

      await expect.poll(async () => (await picture(page)).equals(before)).toBe(false);
    });
  });
});
