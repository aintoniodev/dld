import { expect, test } from "@playwright/test";
import { BASE } from "./helpers.ts";

import { canvas, clickNode, listedHeadings, listedSlugs, panel, picture } from "./graph-helpers.ts";

// Reduced motion keeps the graph from turning, so a node stays where the layout puts it while Playwright clicks it.
test.use({ reducedMotion: "reduce" });

test.describe("graph", () => {
  test("draws the graph in a canvas the reader can drag to rotate", async ({ page }) => {
    await page.goto(`${BASE}/`);
    await expect(canvas(page)).toBeVisible();
    const box = (await canvas(page).boundingBox())!;
    expect(box.width).toBeGreaterThan(600);
    expect(box.height).toBeGreaterThan(400);

    const before = await canvas(page).screenshot();
    // A press on empty space and a drag turns the graph; with reduced motion nothing else would change the picture.
    // (the search sits over the top left, so the drag starts at the top right)
    await page.mouse.move(box.x + box.width - 40, box.y + 60);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width - 240, box.y + 110, { steps: 8 });
    await page.mouse.up();
    await expect(panel(page)).toHaveCount(0);
    await expect.poll(async () => (await canvas(page).screenshot()).equals(before)).toBe(false);
  });

  test.describe("corner mark", () => {
    const LANGS = [
      { path: "", name: "Words for the Singularity" },
      { path: "/en", name: "Words for the Singularity" },
    ] as const;

    for (const lang of LANGS) {
      test(`${lang.path || "/"}: shows the brand mark and "${lang.name}" in the graph's bottom-left corner on a wide screen`, async ({ page }) => {
        await page.setViewportSize({ width: 1280, height: 720 });
        await page.goto(`${BASE}${lang.path}/`);
        await expect(canvas(page)).toBeVisible();

        const mark = page.getByText(lang.name, { exact: true }).last();
        await expect(mark).toBeVisible();
        const [text, graphBox] = [(await mark.boundingBox())!, (await canvas(page).boundingBox())!];
        expect(text.x).toBeLessThan(graphBox.x + graphBox.width / 4);
        expect(text.y).toBeGreaterThan(graphBox.y + graphBox.height * 0.75);
        // It sits on the graph, not off the screen, and is never in the way of a click.
        expect(text.y + text.height).toBeLessThanOrEqual(720);
        await expect(mark.locator("svg")).toBeVisible();
        expect(await mark.evaluate((el) => getComputedStyle(el).pointerEvents)).toBe("none");
      });
    }

    test("is hidden on narrower screens (under 800px), where the carousel takes the bottom", async ({ page }) => {
      await page.setViewportSize({ width: 799, height: 720 });
      await page.goto(`${BASE}/`);
      await expect(canvas(page)).toBeVisible();
      await expect(page.getByText("Words for the Singularity", { exact: true }).last()).toBeHidden();

      await page.setViewportSize({ width: 375, height: 667 });
      await expect(page.getByText("Words for the Singularity", { exact: true }).last()).toBeHidden();
    });
  });

  test("keeps the accessible text list in the DOM", async ({ page }) => {
    await page.goto(`${BASE}/`);

    await expect(page.getByRole("article", { name: "Attention", exact: true })).toBeVisible();
  });

  test("clicking the canvas over a node opens that Term's panel", async ({ page }) => {
    await page.goto(`${BASE}/`);
    await expect(panel(page)).toHaveCount(0);

    await clickNode(page, "attention");

    await expect(panel(page).getByRole("heading", { level: 2, name: "Attention" })).toBeVisible();
    await expect(page).toHaveURL(`${BASE}/?term=attention`);
  });

  test("clicking empty space leaves the graph as it was", async ({ page }) => {
    await page.goto(`${BASE}/`);
    const box = (await canvas(page).boundingBox())!;

    await page.mouse.click(box.x + 8, box.y + 8);

    await expect(panel(page)).toHaveCount(0);
  });
});

test.describe("moving around the graph", () => {
  test("the zoom buttons bring the graph closer and put it back", async ({ page }) => {
    await page.goto(`${BASE}/`);
    await expect(page.getByRole("group", { name: /^(Cargando|Loading)$/ })).toHaveCount(0);
    const opening = await picture(page);

    await page.getByRole("button", { name: "Acercar" }).click();
    await expect.poll(async () => (await picture(page)).equals(opening)).toBe(false);

    await page.getByRole("button", { name: "Restablecer la vista" }).click();
    await expect.poll(async () => (await picture(page)).equals(opening)).toBe(true);
  });

  test("clicking empty space closes the open Term", async ({ page }) => {
    await page.goto(`${BASE}/?term=attention`);
    await expect(panel(page)).toBeVisible();
    const box = (await canvas(page).boundingBox())!;

    await page.mouse.click(box.x + 8, box.y + box.height / 2);

    await expect(panel(page)).toHaveCount(0);
    await expect(page).toHaveURL(`${BASE}/`);
  });
});

test.describe("Term panel", () => {
  test("opens on a node click with every field of the Term in the active language", async ({ page }) => {
    await page.goto(`${BASE}/`);
    await expect(panel(page)).toHaveCount(0);
    const slugs = await listedSlugs(page);

    await clickNode(page, "attention");

    const termPanel = panel(page);
    await expect(termPanel).toBeVisible();
    await expect(termPanel.getByText("Attention & Transformers")).toBeVisible();
    await expect(termPanel.getByText(`${String(slugs.indexOf("attention") + 1).padStart(2, "0")} / ${slugs.length}`)).toBeVisible();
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
    await clickNode(page, "attention");

    await panel(page).getByRole("link", { name: "softmax", exact: true }).click();

    await expect(panel(page).getByRole("heading", { level: 2, name: "Softmax" })).toBeVisible();
    await expect(page).toHaveURL(`${BASE}/?term=softmax`);
  });

  test("moves through Terms with prev/next buttons in dictionary order, and closes back to the graph", async ({ page }) => {
    await page.goto(`${BASE}/`);
    const slugs = await listedSlugs(page);
    const names = await listedHeadings(page).allTextContents();
    const at = slugs.indexOf("attention");

    await clickNode(page, "attention");
    await panel(page).getByRole("button", { name: "Término siguiente" }).click();
    await expect(panel(page).getByRole("heading", { level: 2 })).toHaveText(names[at + 1]!);
    await expect(page).toHaveURL(`${BASE}/?term=${slugs[at + 1]}`);

    await panel(page).getByRole("button", { name: "Término anterior" }).click();
    await panel(page).getByRole("button", { name: "Término anterior" }).click();
    await expect(panel(page).getByRole("heading", { level: 2 })).toHaveText(names[at - 1]!);

    await panel(page).getByRole("button", { name: "Cerrar" }).click();
    await expect(panel(page)).toHaveCount(0);
    await expect(page).toHaveURL(`${BASE}/`);
    await expect(canvas(page)).toBeVisible();
  });

  test("moves with the arrow keys and closes with Escape", async ({ page }) => {
    await page.goto(`${BASE}/`);
    const slugs = await listedSlugs(page);
    const names = await listedHeadings(page).allTextContents();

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
});

test.describe("deep links", () => {
  test("?term= opens the panel on load, and navigating updates the URL", async ({ page }) => {
    await page.goto(`${BASE}/?term=dropout`);
    await expect(panel(page).getByRole("heading", { level: 2, name: "Dropout" })).toBeVisible();

    await clickNode(page, "softmax");
    await expect(page).toHaveURL(`${BASE}/?term=softmax`);

    await page.goBack();
    await expect(page).toHaveURL(`${BASE}/?term=dropout`);
    await expect(panel(page).getByRole("heading", { level: 2, name: "Dropout" })).toBeVisible();
  });

  test("an unknown ?term= shows the plain graph", async ({ page }) => {
    await page.goto(`${BASE}/?term=nope`);

    await expect(canvas(page)).toBeVisible();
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
    await clickNode(page, "softmax");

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
    await expect(canvas(page)).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

    await clickNode(page, "attention");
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

test.describe("sharpness", () => {
  test.use({ deviceScaleFactor: 2 });

  // Brave reports a made-up `deviceMemory`, often 4 on a machine with far more.
  test("draws at the screen's resolution whatever memory is reported, and follows the window to another screen", { tag: "@webgl" }, async ({ page }) => {
    await page.addInitScript(() => Object.defineProperty(navigator, "deviceMemory", { get: () => 4, configurable: true }));
    await page.goto(`${BASE}/`);
    await expect(canvas(page)).toBeVisible();
    const drawing = () =>
      canvas(page).evaluate((node: HTMLCanvasElement) => ({
        scale: Math.round((node.width / node.clientWidth) * 10) / 10,
        antialias: node.getContext("webgl2")!.getContextAttributes()!.antialias,
      }));
    await expect.poll(drawing).toEqual({ scale: 2, antialias: true });

    const { width, height } = page.viewportSize()!;
    const session = await page.context().newCDPSession(page);
    // Emulated Chromium only reports the new pixel ratio when the size changes too.
    await session.send("Emulation.setDeviceMetricsOverride", { width: width - 1, height, deviceScaleFactor: 1, mobile: false });
    await expect.poll(drawing).toEqual({ scale: 1, antialias: true });
  });
});
