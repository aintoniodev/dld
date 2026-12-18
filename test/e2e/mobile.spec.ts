import { expect, test, type Page } from "@playwright/test";
import { canvas, clickNode, panel } from "./graph-helpers.ts";
import { BASE } from "./helpers.ts";

// The phone experience: cooperative touch on the graph (pan-y page scroll vs rotate vs pinch),
// semantic zoom labels, adaptive data loading, and 44px touch targets. Chromium touch input is
// dispatched through CDP, the same pipeline the carousel swipe test uses.
test.use({ viewport: { width: 375, height: 667 }, hasTouch: true, isMobile: true, reducedMotion: "reduce" });

/** Sends one touch gesture: `path` is the finger positions (1 or 2) at each step of the gesture. */
async function touchGesture(page: Page, path: { x: number; y: number }[][]) {
  const session = await page.context().newCDPSession(page);
  try {
    await session.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: path[0]!.map((point, index) => ({ ...point, id: index + 1 })),
    });
    for (const points of path.slice(1)) {
      await session.send("Input.dispatchTouchEvent", {
        type: "touchMove",
        touchPoints: points.map((point, index) => ({ ...point, id: index + 1 })),
      });
      await page.waitForTimeout(24);
    }
    await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  } finally {
    await session.detach();
  }
}

const steps = (from: { x: number; y: number }[], to: { x: number; y: number }[], count = 10) =>
  Array.from({ length: count + 1 }, (_, i) => from.map((point, index) => ({ x: point.x + ((to[index]!.x - point.x) * i) / count, y: point.y + ((to[index]!.y - point.y) * i) / count })));

/** How many node labels the scene currently shows (opacity set by the label pass). */
async function visibleLabels(page: Page): Promise<number> {
  return page.evaluate(() => document.querySelectorAll(".graph-label").length && [...document.querySelectorAll<HTMLElement>(".graph-label")].filter((label) => Number.parseFloat(label.style.opacity || "0") > 0.1).length);
}

async function canvasCentre(page: Page) {
  const box = (await canvas(page).boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

test.describe("graph touch gestures", () => {
  test("a one-finger vertical swipe on the graph scrolls the page", async ({ page }) => {
    await page.goto(`${BASE}/`);
    await expect(canvas(page)).toBeVisible();
    const centre = await canvasCentre(page);
    expect(await page.evaluate(() => window.scrollY)).toBe(0);

    await touchGesture(page, steps([{ x: centre.x, y: centre.y }], [{ x: centre.x, y: centre.y - 260 }]));

    await expect.poll(() => page.evaluate(() => window.scrollY), { message: "the page should scroll past the graph" }).toBeGreaterThan(80);
  });

  test("a one-finger horizontal drag rotates the graph without scrolling", async ({ page }) => {
    await page.goto(`${BASE}/`);
    await expect(canvas(page)).toBeVisible();
    const centre = await canvasCentre(page);
    const before = await canvas(page).screenshot();

    await touchGesture(page, steps([{ x: centre.x - 80, y: centre.y }], [{ x: centre.x + 80, y: centre.y }]));

    await expect.poll(async () => (await canvas(page).screenshot()).equals(before)).toBe(false);
    expect(await page.evaluate(() => window.scrollY)).toBeLessThan(5);
    await expect(panel(page)).toHaveCount(0);
  });

  test("a two-finger pinch zooms (more labels appear) and leaves the page scroll alone", async ({ page }) => {
    await page.goto(`${BASE}/`);
    await expect(canvas(page)).toBeVisible();
    const centre = await canvasCentre(page);
    const labelsBefore = await visibleLabels(page);
    const pictureBefore = await canvas(page).screenshot();

    // Fingers start 60px apart at the graph's centre and spread to 300px apart: a full 4x-plus pinch,
    // clamped by the scene to the 4x semantic-zoom limit.
    await touchGesture(
      page,
      steps(
        [
          { x: centre.x - 30, y: centre.y },
          { x: centre.x + 30, y: centre.y },
        ],
        [
          { x: centre.x - 150, y: centre.y },
          { x: centre.x + 150, y: centre.y },
        ],
      ),
    );

    await expect.poll(async () => visibleLabels(page), { message: "zooming should reveal more node labels" }).toBeGreaterThan(labelsBefore);
    expect(await page.evaluate(() => window.scrollY)).toBeLessThan(5);
    await expect.poll(async () => (await canvas(page).screenshot()).equals(pictureBefore)).toBe(false);
  });
});

test.describe("data split", () => {
  test("the index JSON has no Term content, and a Term's content loads on demand", async ({ page, request }) => {
    const index = (await (await request.get(`${BASE}/data/es.json`)).json()) as Record<string, unknown> & {
      nodes: { slug: string; name: string }[];
      termBase: string;
    };
    expect(index["terms"]).toBeUndefined();
    expect(index.nodes.length).toBeGreaterThan(10);
    expect(index.nodes.find((node) => node.slug === "attention")?.name).toBe("Attention");
    expect(index.termBase).toContain("/data/es/terms/");

    const term = (await (await request.get(`${index.termBase}attention.json`)).json()) as { slug: string; blocks: unknown[]; markdown: string };
    expect(term.slug).toBe("attention");
    expect(term.blocks.length).toBeGreaterThan(0);
    expect(term.markdown).toContain("Attention");

    // And the panel still opens, fetching that Term's JSON on the way.
    await page.goto(`${BASE}/?term=attention`);
    await expect(panel(page).getByRole("heading", { level: 2, name: "Attention" })).toBeVisible();
  });
});

test.describe("touch targets and text size", () => {
  /** Every control in the viewport under 44x44, with the documented exclusions applied. */
  async function undersizedControls(page: Page) {
    return page.evaluate(() => {
      const bad: string[] = [];
      for (const el of document.querySelectorAll<HTMLElement>("a, button, [role='button']")) {
        const rect = el.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) continue;
        const style = getComputedStyle(el);
        if (style.display === "none" || style.visibility === "hidden") continue;
        const inViewport = rect.right > 0 && rect.bottom > 0 && rect.left < innerWidth && rect.top < innerHeight;
        if (!inViewport) continue;
        // Documented exclusion (WCAG 2.5.5 inline exception): links inside running prose — a Term
        // link inside a definition or dialogue paragraph — are sized by the sentence, not by 44px.
        if (el.closest(".panel-blocks p, .panel-blocks li, .term-page p, .term-page li")) continue;
        if (rect.width < 43.5 || rect.height < 43.5) {
          bad.push(`${el.tagName.toLowerCase()} "${el.getAttribute("aria-label") ?? el.textContent?.trim().slice(0, 24)}" ${Math.round(rect.width)}x${Math.round(rect.height)}`);
        }
      }
      return bad;
    });
  }

  test("header controls, the settings button and menu are at least 44x44", async ({ page }) => {
    await page.goto(`${BASE}/`);
    await expect(canvas(page)).toBeVisible();
    expect(await undersizedControls(page)).toEqual([]);

    await page.getByRole("button", { name: "Ajustes", exact: true }).click();
    await expect(page.getByRole("group", { name: "Ajustes", exact: true })).toBeVisible();
    expect(await undersizedControls(page)).toEqual([]);
  });

  test("the open panel's controls (close, chips, pager, share) are at least 44x44", async ({ page }) => {
    await page.goto(`${BASE}/`);
    await clickNode(page, "attention");
    await expect(panel(page).getByRole("heading", { level: 2, name: "Attention" })).toBeVisible();
    // Scroll the sheet's own column to the bottom so the pager (its last block) reaches the viewport.
    await panel(page).evaluate((el) => el.scrollTo({ top: el.scrollHeight }));
    expect(await undersizedControls(page)).toEqual([]);
  });

  test("no header or label text renders below 12px", async ({ page }) => {
    await page.goto(`${BASE}/?term=attention`);
    await expect(panel(page).getByRole("heading", { level: 2, name: "Attention" })).toBeVisible();
    const sizes = await page.evaluate(() => {
      const pick = (selector: string) => {
        const el = document.querySelector(selector);
        return el ? Number.parseFloat(getComputedStyle(el).fontSize) : Number.POSITIVE_INFINITY;
      };
      return {
        headerLink: pick(".main-nav a"),
        panelMeta: pick(".panel-meta"),
        graphLabel: pick(".graph-label"),
      };
    });
    for (const [name, size] of Object.entries(sizes)) expect(size, `${name} font-size`).toBeGreaterThanOrEqual(12);
  });

  test("the header fits a 320px-wide phone without horizontal overflow", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await page.goto(`${BASE}/`);
    await expect(canvas(page)).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    const headerRight = await page.evaluate(() => {
      const header = document.querySelector(".site-header")!;
      return Math.max(...[...header.querySelectorAll("a, button")].map((el) => el.getBoundingClientRect().right));
    });
    expect(headerRight).toBeLessThanOrEqual(320);
  });
});

test.describe("papers touch targets", () => {
  test("paper pills are at least 44px tall on the papers feed", async ({ page }) => {
    await page.goto(`${BASE}/papers/`);
    await expect(page.locator(".paper-pills a").first()).toBeVisible();
    const heights = await page.locator(".paper-pills a").evaluateAll((els) => els.map((el) => el.getBoundingClientRect().height).filter((height) => height > 0));
    expect(heights.length).toBeGreaterThan(0);
    for (const height of heights) expect(height).toBeGreaterThanOrEqual(43.5);
  });
});
