import { expect, test, type Page } from "@playwright/test";
import { BASE } from "./helpers.ts";

import { canvas, picture, panel } from "./graph-helpers.ts";

// Reduced motion keeps the graph from turning, so the only thing that changes its picture is the search.
test.use({ reducedMotion: "reduce" });

/** Opens the page and waits for the graph: a result opens a Term only once the explorer has loaded the Term list. */
async function open(page: Page, url: string) {
  await page.goto(url);
  await expect(canvas(page)).toBeVisible();
}
const looksDifferentFrom = (page: Page, before: Buffer) => expect.poll(async () => (await picture(page)).equals(before)).toBe(false);
const looksTheSameAs = (page: Page, before: Buffer) => expect.poll(async () => (await picture(page)).equals(before)).toBe(true);
const searchBox = (page: Page, label: string) => page.getByRole("searchbox", { name: label });
const results = (page: Page, label: string) => page.getByRole("list", { name: label });

test.describe("search (Spanish)", () => {
  test("filters Terms by name and definition, highlights them and their Connections, and counts the matches", async ({ page }) => {
    await open(page, `${BASE}/`);
    const plain = await picture(page);
    const total = await page.locator("article.term").count();

    // "ponderada" is only in the Spanish definition of Attention ("media ponderada"), not in its name.
    await searchBox(page, "Buscar términos").fill("ponderada");

    await expect(page.getByRole("status")).toHaveText(/^\d+ resultados?$/);
    const list = results(page, "Resultados de la búsqueda");
    await expect(list.getByRole("button", { name: /^Attention/ })).toBeVisible();
    const count = await list.getByRole("button").count();
    await expect(page.getByRole("status")).toHaveText(count === 1 ? "1 resultado" : `${count} resultados`);

    // The matches are lit and the rest dimmed, so the graph no longer looks the way it did.
    await looksDifferentFrom(page, plain);
    expect(count).toBeLessThan(total);
  });

  test("ignores accents: 'posicion' finds the Terms that say 'posición'", async ({ page }) => {
    await open(page, `${BASE}/`);

    await searchBox(page, "Buscar términos").fill("posicion");

    await expect(results(page, "Resultados de la búsqueda").getByRole("button", { name: /^Attention/ })).toBeVisible();
  });

  test("writes ?q= while searching and removes it when the box is cleared", async ({ page }) => {
    await open(page, `${BASE}/`);
    const plain = await picture(page);

    await searchBox(page, "Buscar términos").fill("atencion");
    await expect(page).toHaveURL(`${BASE}/?q=atencion`);

    await searchBox(page, "Buscar términos").fill("");
    await expect(page).toHaveURL(`${BASE}/`);
    await expect(page.getByRole("status")).toHaveText("");
    await looksTheSameAs(page, plain);
    await expect(results(page, "Resultados de la búsqueda")).toHaveCount(0);
  });

  test("restores the search from ?q= on load", async ({ page }) => {
    await open(page, `${BASE}/?q=ponderada`);

    await expect(searchBox(page, "Buscar términos")).toHaveValue("ponderada");
    await expect(results(page, "Resultados de la búsqueda").getByRole("button", { name: /^Attention/ })).toBeVisible();
  });

  test("clicking a result opens the panel on that Term and keeps the search", async ({ page }) => {
    await open(page, `${BASE}/`);
    await searchBox(page, "Buscar términos").fill("ponderada");

    await results(page, "Resultados de la búsqueda").getByRole("button", { name: /^Attention/ }).click();

    await expect(panel(page).getByRole("heading", { level: 2, name: "Attention" })).toBeVisible();
    await expect(page).toHaveURL(`${BASE}/?q=ponderada&term=attention`);
    await expect(searchBox(page, "Buscar términos")).toHaveValue("ponderada");
  });

  test("Enter in the box opens the first result", async ({ page }) => {
    await open(page, `${BASE}/`);

    await searchBox(page, "Buscar términos").fill("softmax");
    await searchBox(page, "Buscar términos").press("Enter");

    await expect(panel(page).getByRole("heading", { level: 2, name: "Softmax" })).toBeVisible();
  });

  test("says so when nothing matches, and dims the whole graph", async ({ page }) => {
    await open(page, `${BASE}/`);
    const plain = await picture(page);

    await searchBox(page, "Buscar términos").fill("zzzzqqq");

    await expect(page.getByRole("status")).toHaveText("Sin resultados");
    await looksDifferentFrom(page, plain);
  });

  test("follows the browser's back button between searches that opened a Term", async ({ page }) => {
    await open(page, `${BASE}/`);
    await searchBox(page, "Buscar términos").fill("ponderada");
    await results(page, "Resultados de la búsqueda").getByRole("button", { name: /^Attention/ }).click();
    await expect(panel(page)).toBeVisible();

    await page.goBack();

    await expect(panel(page)).toHaveCount(0);
    await expect(page).toHaveURL(`${BASE}/?q=ponderada`);
    await expect(searchBox(page, "Buscar términos")).toHaveValue("ponderada");
  });
});

test.describe("search (English)", () => {
  test("filters Terms by name and definition in English", async ({ page }) => {
    await open(page, `${BASE}/en/`);

    await searchBox(page, "Search Terms").fill("weighted average");

    await expect(page.getByRole("status")).toHaveText(/^\d+ results?$/);
    await expect(results(page, "Search results").getByRole("button", { name: /^Attention/ })).toBeVisible();
    await expect(page).toHaveURL(`${BASE}/en/?q=weighted+average`);
  });

  test("clicking a result opens the right Term", async ({ page }) => {
    await open(page, `${BASE}/en/?q=dropout`);

    await expect(searchBox(page, "Search Terms")).toHaveValue("dropout");
    await results(page, "Search results").getByRole("button", { name: /^Dropout/ }).click();

    await expect(panel(page).getByRole("heading", { level: 2, name: "Dropout" })).toBeVisible();
  });

  test("says so when nothing matches", async ({ page }) => {
    await open(page, `${BASE}/en/?q=zzzzqqq`);

    await expect(page.getByRole("status")).toHaveText("No results");
  });
});

test.describe("search and language", () => {
  test("switching language keeps the query and re-runs it over the other language's text", async ({ page }) => {
    await open(page, `${BASE}/?q=ponderada`);
    await expect(results(page, "Resultados de la búsqueda").getByRole("button", { name: /^Attention/ })).toBeVisible();

    await page.getByRole("link", { name: "English" }).click();

    // "ponderada" only exists in the Spanish text, so the English index finds nothing.
    await expect(page).toHaveURL(`${BASE}/en/?q=ponderada`);
    await expect(searchBox(page, "Search Terms")).toHaveValue("ponderada");
    await expect(page.getByRole("status")).toHaveText("No results");

    await searchBox(page, "Search Terms").fill("weighted");
    await expect(results(page, "Search results").getByRole("button", { name: /^Attention/ })).toBeVisible();

    await page.getByRole("link", { name: "Español" }).click();
    await expect(page).toHaveURL(`${BASE}/?q=weighted`);
    await expect(page.getByRole("status")).toHaveText("Sin resultados");
  });

  test("the language toggle keeps both the query and the open Term", async ({ page }) => {
    await open(page, `${BASE}/?q=ponderada`);
    await results(page, "Resultados de la búsqueda").getByRole("button", { name: /^Attention/ }).click();
    await expect(panel(page)).toBeVisible();

    await page.getByRole("link", { name: "English" }).click();

    await expect(page).toHaveURL(`${BASE}/en/?q=ponderada&term=attention`);
    await expect(panel(page).getByRole("heading", { level: 2, name: "Attention" })).toBeVisible();
  });
});

test.describe("search index", () => {
  test("is served per language under the base path", async ({ request }) => {
    for (const lang of ["es", "en"]) {
      const response = await request.get(`${BASE}/data/search/${lang}.json`);
      expect(response.status()).toBe(200);
      const index = (await response.json()) as { slug: string; name: string; text: string }[];
      expect(index.length).toBeGreaterThan(10);
      expect(index.find((entry) => entry.slug === "attention")?.name).toBe("Attention");
    }
  });
});
