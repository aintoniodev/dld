import { expect, test, type Page } from "@playwright/test";
import { homePose, pickNode, project } from "../../src/graph/camera3d.ts";
import { termGraph } from "../../src/graph/term-graph.ts";
import type { GraphData } from "../../src/graph/types.ts";
import { BASE } from "./helpers.ts";

// The small graph on a Term page: the Term and its direct Connections, in 3D, loaded after the page is shown.
test.use({ reducedMotion: "reduce" });

const small = (page: Page) => page.getByRole("group", { name: /Grafo de las conexiones|Graph of the Term/ });

async function dataFor(page: Page, lang: "es" | "en"): Promise<GraphData> {
  return (await (await page.request.get(`${BASE}/data/${lang}.json`)).json()) as GraphData;
}

/** Where `slug`'s node is on the page, in the small graph's opening view (the same maths the scene uses). */
async function nodePosition(page: Page, data: GraphData, term: string, slug: string) {
  const layout = termGraph(data, term)!.layout;
  const canvas = small(page).locator("canvas");
  await canvas.scrollIntoViewIfNeeded(); // the mouse works in viewport coordinates
  const box = (await canvas.boundingBox())!;
  const viewport = { width: box.width, height: box.height };
  const pose = homePose(layout.extent, viewport);
  const node = layout.nodes.find((candidate) => candidate.slug === slug)!;
  const screen = project(node.position, pose, viewport)!;
  expect(pickNode(layout.nodes, pose, viewport, screen.x, screen.y)).toBe(slug);
  return { x: box.x + screen.x, y: box.y + screen.y };
}

for (const lang of ["es", "en"] as const) {
  const path = lang === "es" ? "" : "/en";

  test.describe(`${lang}: small graph on a Term page`, () => {
    test("draws the Term and its direct Connections, and clicking a neighbour opens its page @webgl", async ({ page }) => {
      await page.goto(`${BASE}${path}/terms/attention/`);
      await expect(small(page).locator("canvas")).toBeVisible();

      const data = await dataFor(page, lang);
      const drawn = termGraph(data, "attention")!.layout.nodes.map((node) => node.slug);
      const connected = data.edges.flatMap(({ source, target }) => (source === "attention" ? [target] : target === "attention" ? [source] : []));
      expect([...drawn].sort()).toEqual(["attention", ...new Set(connected)].sort());

      const { x, y } = await nodePosition(page, data, "attention", "softmax");
      await page.mouse.click(x, y);
      await expect(page).toHaveURL(`${BASE}${path}/terms/softmax/`);
      await expect(page.getByRole("heading", { level: 1, name: "Softmax" })).toBeVisible();
    });

    test("is not offered when WebGL is missing, and the Connects-to links remain", async ({ page }) => {
      await page.addInitScript(() => {
        HTMLCanvasElement.prototype.getContext = () => null;
      });
      await page.goto(`${BASE}${path}/terms/attention/`);
      await expect(page.getByRole("heading", { level: 1, name: "Attention" })).toBeVisible();
      await page.waitForLoadState("networkidle");
      await expect(small(page)).toHaveCount(0);
      await expect(page.getByRole("heading", { level: 2, name: /Conexiones en el grafo|Connections in the graph/ })).toBeHidden();
      await expect(page.getByRole("navigation", { name: /Conecta con|Connects to/ }).getByRole("link", { name: "Softmax" })).toBeVisible();
    });

    test.describe("without JavaScript", () => {
      test.use({ javaScriptEnabled: false });

      test("the page is complete and shows no graph", async ({ page }) => {
        await page.goto(`${BASE}${path}/terms/attention/`);
        await expect(page.getByRole("heading", { level: 1, name: "Attention" })).toBeVisible();
        await expect(page.getByRole("navigation", { name: /Conecta con|Connects to/ }).getByRole("link", { name: "Softmax" })).toBeVisible();
        await expect(page.locator("canvas")).toHaveCount(0);
        await expect(page.getByRole("heading", { level: 2, name: /Conexiones en el grafo|Connections in the graph/ })).toBeHidden();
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

test("loads Three.js only after the page content is shown @webgl", async ({ page }) => {
  const requested: { url: string; afterLoad: boolean }[] = [];
  let loaded = false;
  page.on("load", () => {
    loaded = true;
  });
  page.on("request", (request) => {
    if (request.resourceType() === "script") requested.push({ url: request.url(), afterLoad: loaded });
  });

  await page.goto(`${BASE}/terms/attention/`);
  await expect(page.getByRole("heading", { level: 1, name: "Attention" })).toBeVisible();
  await expect(small(page).locator("canvas")).toBeVisible();

  const threeChunks: string[] = [];
  for (const { url } of requested) {
    const body = await (await page.request.get(url)).text();
    if (body.includes("WebGLRenderer")) threeChunks.push(url);
  }
  expect(threeChunks.length).toBeGreaterThan(0);
  for (const url of threeChunks) expect(requested.find((entry) => entry.url === url)?.afterLoad).toBe(true);
  // The Term page's own script is there from the start; the graph is not part of it.
  expect(requested.filter((entry) => !entry.afterLoad).every((entry) => !threeChunks.includes(entry.url))).toBe(true);
});
