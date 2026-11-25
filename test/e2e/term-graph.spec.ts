import { expect, test, type Page } from "@playwright/test";
import { termGraph } from "../../src/graph/term-graph.ts";
import { graphData, nodeScreenPosition } from "./graph-helpers.ts";
import { BASE } from "./helpers.ts";

// The small graph on a Term page: the Term and its direct Connections, in 3D, loaded after the page is shown.
test.use({ reducedMotion: "reduce" });

const small = (page: Page) => page.getByRole("group", { name: /Grafo de las conexiones|Graph of the Term/ });
const smallTitle = (page: Page) => page.getByRole("heading", { level: 2, name: /Conexiones en el grafo|Connections in the graph/ });

for (const lang of ["es", "en"] as const) {
  const path = lang === "es" ? "" : "/en";

  test.describe(`${lang}: small graph on a Term page`, () => {
    test("draws the Term and its direct Connections, and clicking a neighbour opens its page @webgl", async ({ page }) => {
      await page.goto(`${BASE}${path}/terms/attention/`);
      await expect(small(page).locator("canvas")).toBeVisible();

      const data = await graphData(page, lang);
      const drawn = termGraph(data, "attention")!.layout.nodes.map((node) => node.slug);
      const connected = data.connections.flatMap(({ source, target }) => (source === "attention" ? [target] : target === "attention" ? [source] : []));
      expect([...drawn].sort()).toEqual(["attention", ...new Set(connected)].sort());

      const { x, y } = await nodeScreenPosition(small(page).locator("canvas"), termGraph(data, "attention")!.layout, "softmax");
      await page.mouse.click(x, y);
      await expect(page).toHaveURL(`${BASE}${path}/terms/softmax/`);
      await expect(page.getByRole("heading", { level: 1, name: "Softmax" })).toBeVisible();
    });

    test("is not offered when WebGL is missing, and the Connects-to links remain", async ({ page }) => {
      await page.addInitScript(() => {
        const w = window as unknown as { __contextRequests: number };
        w.__contextRequests = 0;
        HTMLCanvasElement.prototype.getContext = () => {
          w.__contextRequests++;
          return null;
        };
      });
      await page.goto(`${BASE}${path}/terms/attention/`);
      await expect(page.getByRole("heading", { level: 1, name: "Attention" })).toBeVisible();
      // The page asked for a WebGL context and was refused: only then is "no graph" the settled answer.
      await expect.poll(() => page.evaluate(() => (window as unknown as { __contextRequests: number }).__contextRequests)).toBeGreaterThan(0);
      await expect(smallTitle(page)).toBeHidden();
      await expect(small(page)).toHaveCount(0);
      await expect(page.getByRole("navigation", { name: /Conecta con|Connects to/ }).getByRole("link", { name: "Softmax" })).toBeVisible();
    });

    test.describe("without JavaScript", () => {
      test.use({ javaScriptEnabled: false });

      test("the page is complete and shows no graph", async ({ page }) => {
        await page.goto(`${BASE}${path}/terms/attention/`);
        await expect(page.getByRole("heading", { level: 1, name: "Attention" })).toBeVisible();
        await expect(page.getByRole("navigation", { name: /Conecta con|Connects to/ }).getByRole("link", { name: "Softmax" })).toBeVisible();
        await expect(page.locator("canvas")).toHaveCount(0);
        await expect(smallTitle(page)).toBeHidden();
      });
    });
  });
}

test("draws under the strict CSP, with no console errors and no inline scripts @webgl", async ({ page }) => {
  const problems: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") problems.push(message.text());
  });
  page.on("pageerror", (error) => problems.push(error.message));
  await page.goto(`${BASE}/terms/attention/`);
  await expect(small(page).locator("canvas")).toBeVisible();
  expect(problems).toEqual([]);
  await expect(page.locator("script:not([src])")).toHaveCount(0);
});

/** How much script (compressed bytes) the browser had fetched by its own `load` event, and how much in all by now. */
async function scriptBytes(page: Page) {
  return page.evaluate(() => {
    const [navigation] = performance.getEntriesByType("navigation") as PerformanceNavigationTiming[];
    const scripts = (performance.getEntriesByType("resource") as PerformanceResourceTiming[]).filter((entry) => new URL(entry.name).pathname.endsWith(".js"));
    const sum = (entries: PerformanceResourceTiming[]) => entries.reduce((total, entry) => total + entry.encodedBodySize, 0);
    return { beforeLoad: sum(scripts.filter((entry) => entry.startTime < navigation!.loadEventStart)), total: sum(scripts) };
  });
}

test("the page is complete before the graph, and the graph's code comes only after it @webgl", async ({ page }) => {
  // Hold the graph's data back: while it is held the page must already be whole, with no graph on screen.
  let release = () => {};
  const gate = new Promise<void>((resolve) => (release = resolve));
  await page.route(`**${BASE}/data/es.json`, async (route) => {
    await gate;
    await route.continue();
  });

  await page.goto(`${BASE}/terms/attention/`);
  await expect(page.getByRole("heading", { level: 1, name: "Attention" })).toBeVisible();
  await expect(page.getByRole("heading", { level: 2, name: "Intuición" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: /Conecta con/ }).getByRole("link", { name: "Softmax" })).toBeVisible();
  await expect(small(page)).toHaveCount(0);
  await expect(smallTitle(page)).toBeHidden();

  // Up to the browser's own `load` it fetched only the page's small scripts: nothing like React or Three.js yet.
  const held = await scriptBytes(page);
  expect(held.beforeLoad).toBeLessThan(30_000);

  release();
  await expect(small(page).locator("canvas")).toBeVisible();
  await expect(smallTitle(page)).toBeVisible();

  // The graph's code (React and Three.js) is far bigger than the page's own scripts, and all of it came after `load`.
  const drawn = await scriptBytes(page);
  expect(drawn.beforeLoad).toBe(held.beforeLoad);
  expect(drawn.total).toBeGreaterThan(held.beforeLoad * 10);
});
