// Helpers for driving the 3D graph the way a reader does: through the canvas, with the mouse.
// The graph has no test-only hooks. To click a node we work out where it is on screen from the same pure layout
// and camera maths the scene uses, for the graph's opening view (reduced motion keeps it from turning).
import { expect, type Page } from "@playwright/test";
import { homePose, pickNode, project } from "../../src/graph/camera3d.ts";
import { layoutGraph } from "../../src/graph/layout3d.ts";
import type { GraphData } from "../../src/graph/types.ts";
import { BASE } from "./helpers.ts";

export const graph = (page: Page) => page.getByRole("group", { name: /Grafo|Graph/ });
export const canvas = (page: Page) => graph(page).locator("canvas");
export const panel = (page: Page) => page.getByRole("complementary");

/** Term slugs in dictionary order, read from the accessible text list (already ordered by Section, then Term). */
export async function listedSlugs(page: Page): Promise<string[]> {
  return page.locator("article.term").evaluateAll((els) => els.map((el) => el.id));
}

/** Where `slug` is on the page right now, in the graph's opening view. Throws if something else would be hit there. */
export async function nodePosition(page: Page, slug: string): Promise<{ x: number; y: number }> {
  await expect(canvas(page)).toBeVisible();
  const lang = new URL(page.url()).pathname.startsWith(`${BASE}/en/`) ? "en" : "es";
  const response = await page.request.get(`${BASE}/data/${lang}.json`);
  const data = (await response.json()) as GraphData;
  const layout = layoutGraph(data.nodes, data.edges, data.sections);
  const box = (await canvas(page).boundingBox())!;
  const viewport = { width: box.width, height: box.height };
  const pose = homePose(layout.extent, viewport);
  const node = layout.nodes.find((candidate) => candidate.slug === slug);
  if (!node) throw new Error(`No node for ${slug}`);
  const screen = project(node.position, pose, viewport)!;
  const hit = pickNode(layout.nodes, pose, viewport, screen.x, screen.y);
  if (hit !== slug) throw new Error(`${slug} is covered by ${hit} in the opening view`);
  return { x: box.x + screen.x, y: box.y + screen.y };
}

/**
 * Clicks the canvas over `slug`'s node. The open Term's panel slides over the right third of the graph; if it covers the
 * node, the reader closes it first to get at the graph, as a real reader would.
 */
export async function clickNode(page: Page, slug: string) {
  const { x, y } = await nodePosition(page, slug);
  const isCovered = () => page.evaluate(([px, py]) => !document.elementFromPoint(px!, py!)?.matches("canvas"), [x, y]);
  if (await isCovered()) {
    await panel(page).getByRole("button", { name: /^(Cerrar|Close)$/ }).click();
    await expect(panel(page)).toHaveCount(0);
    // Wait for the slide-out to finish uncovering the node before clicking it.
    await expect.poll(isCovered).toBe(false);
  }
  await page.mouse.click(x, y);
}

/**
 * What the graph looks like right now, as image bytes. The scene has no DOM per node, so "lit", "dimmed" and
 * "coloured" are checked as a changed (or unchanged) picture. The page is scrolled to the top first so the same
 * view always lands on the same pixels, and anything laid over the graph is masked out: the search pill always, the legend and settings on request.
 */
export async function picture(page: Page, options: { maskTools?: boolean } = {}): Promise<Buffer> {
  await expect(canvas(page)).toBeVisible();
  // Let the search pill fold back up (it opens while hovered or focused), so the same area is masked every time.
  await page.mouse.move(0, 0);
  await page.evaluate(() => {
    window.scrollTo(0, 0);
    if (document.activeElement instanceof HTMLInputElement) document.activeElement.blur();
  });
  return canvas(page).screenshot({ mask: [page.locator(".search-pill, .search-results"), ...(options.maskTools ? [page.locator(".graph-tools")] : [])] });
}
