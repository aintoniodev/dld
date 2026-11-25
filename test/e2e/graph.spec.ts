import { expect, test, type Page } from "@playwright/test";
import { BASE } from "./helpers.ts";

// Settle the force layout at once so nodes hold still while Playwright clicks them.
test.use({ reducedMotion: "reduce" });

const graph = (page: Page) => page.getByRole("group", { name: /Grafo|Graph/ });
const node = (page: Page, name: string) => graph(page).getByRole("button", { name, exact: true });
const panel = (page: Page) => page.getByRole("complementary");

/** Term slugs in dictionary order, read from the accessible text list (already ordered by Section, then Term). */
async function listedSlugs(page: Page): Promise<string[]> {
  return page.locator("article.term").evaluateAll((els) => els.map((el) => el.id));
}

test.describe("graph", () => {
  test("renders every Term as a labelled node and every Connection as a line", async ({ page }) => {
    await page.goto(`${BASE}/`);
    const slugs = await listedSlugs(page);
    expect(slugs.length).toBeGreaterThan(10);

    const nodes = graph(page).getByRole("button");
    await expect(nodes).toHaveCount(slugs.length);
    expect(await graph(page).locator("[data-term]").evaluateAll((els) => els.map((el) => el.getAttribute("data-term")))).toEqual(slugs);
    await expect(node(page, "Attention")).toContainText("Attention");

    // attention's English definition links to softmax, so they share a Connection (ADR 0003).
    await expect(graph(page).locator('[data-connection="attention--softmax"]')).toHaveCount(1);
    expect(await graph(page).locator("[data-connection]").count()).toBeGreaterThan(slugs.length / 2);
  });

  test("keeps the accessible text list in the DOM", async ({ page }) => {
    await page.goto(`${BASE}/`);

    await expect(page.getByRole("article", { name: "Attention", exact: true })).toBeVisible();
  });
});

test.describe("Term panel", () => {
  test("opens on a node click with every field of the Term in the active language", async ({ page }) => {
    await page.goto(`${BASE}/`);
    await expect(panel(page)).toHaveCount(0);
    const slugs = await listedSlugs(page);

    await node(page, "Attention").click();

    const termPanel = panel(page);
    await expect(termPanel).toBeVisible();
    await expect(termPanel.getByText("Attention & Transformers")).toBeVisible();
    await expect(termPanel.getByText(`${slugs.indexOf("attention") + 1} / ${slugs.length}`)).toBeVisible();
    await expect(termPanel.getByRole("heading", { level: 2, name: "Attention" })).toBeVisible();
    await expect(termPanel.getByText("Permite que cada posición de una secuencia recoja información")).toBeVisible();
    await expect(termPanel.getByText("construye cada salida como una media ponderada")).toBeVisible();
    await expect(termPanel.getByRole("heading", { name: "Intuición" })).toBeVisible();
    await expect(termPanel.getByText("Buscar respuestas en una biblioteca")).toBeVisible();
    await expect(termPanel.locator(".katex-html")).toBeVisible();
    await expect(termPanel.getByRole("heading", { name: "Se oye por ahí" })).toBeVisible();
    await expect(termPanel.getByText("Todas las heads le meten casi toda la attention")).toBeVisible();
    await expect(termPanel.getByText("Seguramente no.")).toBeVisible();
    await expect(termPanel.getByRole("heading", { name: "Ojo con" })).toBeVisible();
    await expect(termPanel.getByText("Leer los pesos de la attention")).toBeVisible();
    await expect(termPanel.getByRole("heading", { name: "Conecta con" })).toBeVisible();
    await expect(termPanel.getByRole("navigation", { name: "Conecta con" }).getByRole("link", { name: "Softmax" })).toBeVisible();
    await expect(termPanel.getByRole("heading", { name: "Artículos" })).toBeVisible();
    await expect(termPanel.getByRole("link", { name: /Attention Is All You Need/ })).toBeVisible();
  });

  test("omits the formula, Avoid and Papers blocks for a Term that has none", async ({ page }) => {
    await page.goto(`${BASE}/?term=latent-space`);

    const termPanel = panel(page);
    await expect(termPanel.getByRole("heading", { level: 2, name: "Latent space" })).toBeVisible();
    await expect(termPanel.getByRole("heading", { name: "Intuición" })).toBeVisible();
    await expect(termPanel.locator(".katex")).toHaveCount(0);
    await expect(termPanel.getByRole("heading", { name: "Ojo con" })).toHaveCount(0);
    await expect(termPanel.getByRole("heading", { name: "Artículos" })).toHaveCount(0);
  });

  test("follows a Term link inside the full definition", async ({ page }) => {
    await page.goto(`${BASE}/`);
    await node(page, "Attention").click();

    await panel(page).locator(".panel-definition").getByRole("link", { name: "softmax" }).click();

    await expect(panel(page).getByRole("heading", { level: 2, name: "Softmax" })).toBeVisible();
    await expect(page).toHaveURL(`${BASE}/?term=softmax`);
  });

  test("moves through Terms with prev/next buttons in dictionary order, and closes back to the graph", async ({ page }) => {
    await page.goto(`${BASE}/`);
    const slugs = await listedSlugs(page);
    const names = await page.locator("article.term h3").allTextContents();
    const at = slugs.indexOf("attention");

    await node(page, "Attention").click();
    await panel(page).getByRole("button", { name: "Término siguiente" }).click();
    await expect(panel(page).getByRole("heading", { level: 2 })).toHaveText(names[at + 1]!);
    await expect(page).toHaveURL(`${BASE}/?term=${slugs[at + 1]}`);

    await panel(page).getByRole("button", { name: "Término anterior" }).click();
    await panel(page).getByRole("button", { name: "Término anterior" }).click();
    await expect(panel(page).getByRole("heading", { level: 2 })).toHaveText(names[at - 1]!);

    await panel(page).getByRole("button", { name: "Cerrar" }).click();
    await expect(panel(page)).toHaveCount(0);
    await expect(page).toHaveURL(`${BASE}/`);
    await expect(graph(page).getByRole("button")).toHaveCount(slugs.length);
  });

  test("moves with the arrow keys and closes with Escape", async ({ page }) => {
    await page.goto(`${BASE}/`);
    const slugs = await listedSlugs(page);
    const names = await page.locator("article.term h3").allTextContents();

    await page.goto(`${BASE}/?term=${slugs[0]}`);
    await expect(panel(page).getByRole("heading", { level: 2 })).toHaveText(names[0]!);
    await expect(panel(page).getByRole("button", { name: "Término anterior" })).toBeDisabled();

    await page.keyboard.press("ArrowRight");
    await expect(panel(page).getByRole("heading", { level: 2 })).toHaveText(names[1]!);
    await page.keyboard.press("ArrowRight");
    await expect(panel(page).getByRole("heading", { level: 2 })).toHaveText(names[2]!);
    await page.keyboard.press("ArrowLeft");
    await expect(panel(page).getByRole("heading", { level: 2 })).toHaveText(names[1]!);

    await page.keyboard.press("Escape");
    await expect(panel(page)).toHaveCount(0);
    await expect(page).toHaveURL(`${BASE}/`);
  });

  test("the last Term has no next", async ({ page }) => {
    await page.goto(`${BASE}/`);
    const slugs = await listedSlugs(page);

    await page.goto(`${BASE}/?term=${slugs.at(-1)}`);

    await expect(panel(page).getByRole("button", { name: "Término siguiente" })).toBeDisabled();
  });

  test("opens a node from the keyboard", async ({ page }) => {
    await page.goto(`${BASE}/`);

    await node(page, "Softmax").focus();
    await page.keyboard.press("Enter");

    await expect(panel(page).getByRole("heading", { level: 2, name: "Softmax" })).toBeVisible();
  });
});

test.describe("deep links", () => {
  test("?term= opens the panel on load, and navigating updates the URL", async ({ page }) => {
    await page.goto(`${BASE}/?term=dropout`);
    await expect(panel(page).getByRole("heading", { level: 2, name: "Dropout" })).toBeVisible();

    await node(page, "Softmax").click();
    await expect(page).toHaveURL(`${BASE}/?term=softmax`);

    await page.goBack();
    await expect(page).toHaveURL(`${BASE}/?term=dropout`);
    await expect(panel(page).getByRole("heading", { level: 2, name: "Dropout" })).toBeVisible();
  });

  test("an unknown ?term= shows the plain graph", async ({ page }) => {
    await page.goto(`${BASE}/?term=nope`);

    await expect(graph(page).getByRole("button").first()).toBeVisible();
    await expect(panel(page)).toHaveCount(0);
  });

  test("the language toggle switches the panel's content and keeps the open Term", async ({ page }) => {
    await page.goto(`${BASE}/?term=attention`);
    await expect(panel(page).getByText("Permite que cada posición")).toBeVisible();

    await page.getByRole("link", { name: "English" }).click();

    await expect(page).toHaveURL(`${BASE}/en/?term=attention`);
    const termPanel = panel(page);
    await expect(termPanel.getByText("Lets each position in a sequence draw information")).toBeVisible();
    await expect(termPanel.getByText("Attention & Transformers")).toBeVisible();
    await expect(termPanel.getByRole("heading", { name: "Heard in the wild" })).toBeVisible();
  });

  test("the language toggle follows the open Term as it changes", async ({ page }) => {
    await page.goto(`${BASE}/`);
    await node(page, "Softmax").click();

    await page.getByRole("link", { name: "English" }).click();

    await expect(page).toHaveURL(`${BASE}/en/?term=softmax`);
    await expect(panel(page).getByRole("heading", { level: 2, name: "Softmax" })).toBeVisible();
  });
});

test.describe("remembered language", () => {
  test("keeps the open Term when it applies a remembered language", async ({ page }) => {
    await page.goto(`${BASE}/`);
    await page.getByRole("link", { name: "English" }).click();

    await page.goto(`${BASE}/?term=softmax`);

    await expect(page).toHaveURL(`${BASE}/en/?term=softmax`);
    await expect(panel(page).getByRole("heading", { level: 2, name: "Softmax" })).toBeVisible();
  });
});

test.describe("phone width", () => {
  test.use({ viewport: { width: 375, height: 667 } });

  test("the graph and the panel fit the screen without horizontal scroll", async ({ page }) => {
    await page.goto(`${BASE}/`);
    await expect(graph(page).getByRole("button").first()).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

    await node(page, "Attention").click();
    const termPanel = panel(page);
    await expect(termPanel).toBeVisible();
    const box = await termPanel.boundingBox();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(375);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await expect(termPanel.getByRole("button", { name: "Cerrar" })).toBeVisible();
  });
});

test("opening a Term makes no failed or off-base requests", async ({ page }) => {
  const bad: string[] = [];
  page.on("response", (r) => {
    const url = new URL(r.url());
    if (r.status() >= 400 || !url.pathname.startsWith(`${BASE}/`)) bad.push(`${r.status()} ${url.pathname}`);
  });
  page.on("requestfailed", (r) => bad.push(`failed ${r.url()}`));

  await page.goto(`${BASE}/?term=attention`, { waitUntil: "networkidle" });
  await expect(panel(page)).toBeVisible();

  expect(bad).toEqual([]);
  expect(await page.locator("script:not([src])").count()).toBe(0);
});
