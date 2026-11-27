// Helpers for driving the 3D graph the way a reader does: through the canvas, with the mouse.
// The graph has no test-only hooks. To click a node we work out where it is on screen from the same pure layout
// and camera maths the scene uses, for the graph's opening view (reduced motion keeps it from turning).
import { expect, type Locator, type Page } from "@playwright/test";
import { homePose, pickNode, project } from "../../src/graph/camera3d.ts";
import { layoutGraph, type GraphLayout } from "../../src/graph/layout3d.ts";
import type { GraphData } from "../../src/graph/types.ts";
import { BASE } from "./helpers.ts";

export const graph = (page: Page) => page.getByRole("group", { name: /Grafo|Graph/ });
export const canvas = (page: Page) => graph(page).locator("canvas");
export const panel = (page: Page) => page.getByRole("complementary");

/** The text list's Term headings, in dictionary order (the list is ordered by Section, then Term). */
export const listedHeadings = (page: Page) => page.getByRole("article").getByRole("heading", { level: 3 });

/** Term slugs in dictionary order: each heading in the text list links to its Term's page, `.../terms/<slug>/`. */
export async function listedSlugs(page: Page): Promise<string[]> {
  const hrefs = await listedHeadings(page).getByRole("link").evaluateAll((links) => links.map((link) => link.getAttribute("href") ?? ""));
  return hrefs.map((href) => href.split("/").filter(Boolean).at(-1)!);
}

/**
 * Where `slug`'s node is on the page right now, drawn into `target` from `layout`, in the graph's opening view.
 * Throws if another node would be hit there. Works for the home graph and the small graph on a Term page alike.
 */
export async function nodeScreenPosition(target: Locator, layout: GraphLayout, slug: string): Promise<{ x: number; y: number }> {
  await expect(target).toBeVisible();
  await target.scrollIntoViewIfNeeded(); // the mouse works in viewport coordinates
  const box = (await target.boundingBox())!;
  const viewport = { width: box.width, height: box.height };
  const pose = homePose(layout.extent, viewport);
  const node = layout.nodes.find((candidate) => candidate.slug === slug);
  if (!node) throw new Error(`No node for ${slug}`);
  const screen = project(node.position, pose, viewport)!;
  const hit = pickNode(layout.nodes, pose, viewport, screen.x, screen.y);
  if (hit !== slug) throw new Error(`${slug} is covered by ${hit} in the opening view`);
  return { x: box.x + screen.x, y: box.y + screen.y };
}

/** The language's graph data, as the page itself fetches it. */
export async function graphData(page: Page, lang: "es" | "en"): Promise<GraphData> {
  return (await (await page.request.get(`${BASE}/data/${lang}.json`)).json()) as GraphData;
}

/** Where `slug` is on the home page right now, in the graph's opening view. */
export async function nodePosition(page: Page, slug: string): Promise<{ x: number; y: number }> {
  const lang = new URL(page.url()).pathname.startsWith(`${BASE}/en/`) ? "en" : "es";
  const data = await graphData(page, lang);
  return nodeScreenPosition(canvas(page), layoutGraph(data.nodes, data.connections, data.sections), slug);
}

/** What is on top at a point of the page: the canvas, the open Term's panel, or something else (its tag name). */
const topmostAt = (page: Page, x: number, y: number) =>
  page.evaluate(([px, py]) => {
    const hit = document.elementFromPoint(px!, py!);
    if (hit?.matches("canvas")) return "canvas";
    if (hit?.closest("aside, [role=complementary]")) return "panel";
    return hit?.tagName.toLowerCase() ?? "nothing";
  }, [x, y]);

/**
 * Clicks the canvas over `slug`'s node. The open Term's panel slides over the right third of the graph; if it covers the
 * node, the reader closes it first to get at the graph, as a real reader would. Anything else over the node is a bug
 * (or a layout the helper doesn't know), so it fails with a message saying what.
 */
export async function clickNode(page: Page, slug: string) {
  const { x, y } = await nodePosition(page, slug);
  const first = await topmostAt(page, x, y);
  if (first === "panel") {
    await panel(page).getByRole("button", { name: /^(Cerrar|Close)$/ }).click();
    await expect(panel(page)).toHaveCount(0);
    // Wait for the slide-out to finish uncovering the node before clicking it.
    await expect.poll(() => topmostAt(page, x, y)).toBe("canvas");
  } else if (first !== "canvas") {
    throw new Error(`The ${slug} node is covered by a <${first}>, not by the canvas or the Term panel`);
  }
  await page.mouse.click(x, y);
}

/**
 * What the graph looks like right now, as image bytes. The scene has no DOM per node, so "lit", "dimmed" and
 * "coloured" are checked as a changed (or unchanged) picture. The page is scrolled to the top first so the same
 * view always lands on the same pixels, and anything laid over the graph is masked out: the search pill and its
 * results always, the Section legend on request.
 */
export async function picture(page: Page, options: { maskTools?: boolean; maskPanel?: boolean } = {}): Promise<Buffer> {
  await expect(canvas(page)).toBeVisible();
  // The labels are drawn in the page's fonts: a picture taken before they load would differ from one taken after.
  await page.evaluate(() => document.fonts.ready);
  // The panel's slide and reveal run on the browser's own animation clock, not the page's (fakeable) one, and they cover
  // part of the canvas: let them finish so two pictures differ only by what the scene itself did.
  await page.evaluate(() => Promise.all(document.getAnimations().map((animation) => animation.finished)));
  // Let the search pill fold back up (it opens while hovered or focused), so the same area is masked every time.
  await page.mouse.move(0, 0);
  await page.evaluate(() => {
    window.scrollTo(0, 0);
    if (document.activeElement instanceof HTMLInputElement) document.activeElement.blur();
  });
  // A page screenshot of the canvas's box, not `canvas.screenshot()`: that one waits for the element to be "stable" with
  // animation frames, which never come while a test holds the page's clock still.
  const box = (await canvas(page).boundingBox())!;
  return page.screenshot({
    clip: box,
    mask: [
      // The pill is the one thing with no user-facing handle of its own: its form is zero-height (the pill floats), so
      // the form's role has no box to mask, and the input inside it is clipped away while the pill is folded.
      page.locator(".search-pill"),
      ...(options.maskPanel ? [panel(page)] : []),
      page.getByRole("list", { name: /Resultados de la búsqueda|Search results/ }),
      ...(options.maskTools ? [page.getByRole("list", { name: /Leyenda de secciones|Section legend/ })] : []),
    ],
  });
}
