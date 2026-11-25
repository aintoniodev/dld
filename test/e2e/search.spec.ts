import { expect, test, type Page } from "@playwright/test";
import { BASE } from "./helpers.ts";

import { canvas, listedHeadings, picture, panel } from "./graph-helpers.ts";

// Reduced motion keeps the graph from turning, so the only thing that changes its picture is the search.
test.use({ reducedMotion: "reduce" });

/**
 * Opens the page and waits for the search to be ready. It does not wait for the graph: a result picked before the
 * explorer has its Term list must still open its Term (see "opens a Term picked before the graph has loaded").
 */
async function open(page: Page, url: string) {
  await page.goto(url);
  await expect(page.getByRole("searchbox")).toBeVisible();
}
const looksDifferentFrom = (page: Page, before: Buffer) => expect.poll(async () => (await picture(page)).equals(before)).toBe(false);
const looksTheSameAs = (page: Page, before: Buffer) => expect.poll(async () => (await picture(page)).equals(before)).toBe(true);
const searchBox = (page: Page, label: string) => page.getByRole("searchbox", { name: label });
const status = (page: Page) => page.getByRole("search").getByRole("status");
/** The count the pill shows beside the field. The live region says the same plus the names, so the full text singles the pill out. */
const hint = (page: Page, text: string | RegExp) => page.getByRole("search").getByText(text, { exact: typeof text === "string" });
const results = (page: Page, label: string) => page.getByRole("list", { name: label });

test.describe("search (Spanish)", () => {
  test("filters Terms by name and definition, highlights them and their Connections, and counts the matches", async ({ page }) => {
    await open(page, `${BASE}/`);
    const plain = await picture(page);
    const total = await listedHeadings(page).count();

    // "ponderada" is only in the Spanish definition of Attention ("media ponderada"), not in its name.
    await searchBox(page, "Buscar términos").fill("ponderada");

    await expect(status(page)).toHaveText(/^\d+ términos?: /);
    const list = results(page, "Resultados de la búsqueda");
    await expect(list.getByRole("button", { name: /^Attention/ })).toBeVisible();
    const count = await list.getByRole("button").count();
    await expect(status(page)).toHaveText(new RegExp(`^${count === 1 ? "1 término" : `${count} términos`}: `));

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
    await expect(status(page)).toHaveText("");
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

    await expect(status(page)).toHaveText("sin resultados");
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

test.describe("search pill", () => {
  test("is a round button that opens into a pill when hovered or focused", async ({ page }) => {
    await open(page, `${BASE}/`);
    const input = searchBox(page, "Buscar términos");
    const width = async () => (await input.boundingBox())!.width;

    const closed = await width();
    expect(closed).toBeLessThan(60);

    await input.hover();
    await expect.poll(width).toBeGreaterThan(200);

    await page.mouse.move(600, 600);
    await expect.poll(width).toBe(closed);

    await input.focus();
    await expect.poll(width).toBeGreaterThan(200);
  });

  for (const [name, keys] of [
    ["/", "/"],
    ["Ctrl+K", "Control+k"],
    ["Ctrl+F", "Control+f"],
    ["Cmd+K", "Meta+k"],
    ["Cmd+F", "Meta+f"],
  ] as const) {
    test(`${name} focuses the search`, async ({ page }) => {
      await open(page, `${BASE}/`);
      await expect(searchBox(page, "Buscar términos")).not.toBeFocused();

      await page.keyboard.press(keys);

      await expect(searchBox(page, "Buscar términos")).toBeFocused();
    });
  }

  test("'/' types a slash when you are already in a text field", async ({ page }) => {
    await open(page, `${BASE}/`);
    await page.keyboard.press("/");

    await page.keyboard.type("a/b");

    await expect(searchBox(page, "Buscar términos")).toHaveValue("a/b");
  });

  test("a shortcut selects the text already in the field", async ({ page }) => {
    await open(page, `${BASE}/?q=ponderada`);

    await page.keyboard.press("Control+k");
    await page.keyboard.type("softmax");

    await expect(searchBox(page, "Buscar términos")).toHaveValue("softmax");
  });

  test("the hint counts the Terms and the results are read out to screen readers", async ({ page }) => {
    await open(page, `${BASE}/`);
    await page.keyboard.press("/");

    await page.keyboard.type("softmax");
    await expect(hint(page, /^\d+ términos$/)).toBeVisible();
    // The top result is read out first.
    await expect(status(page)).toHaveText(/^\d+ términos: Softmax, /);

    await searchBox(page, "Buscar términos").fill("zzzzqqq");
    await expect(hint(page, "sin resultados").first()).toBeVisible();
    await expect(status(page)).toHaveText("sin resultados");

    await searchBox(page, "Buscar términos").fill("");
    await expect(hint(page, /\d+ términos|sin resultados/)).toHaveCount(0);
    await expect(status(page)).toHaveText("");
  });

  test("forgives a misspelling and a half-typed word", async ({ page }) => {
    await open(page, `${BASE}/`);
    const list = results(page, "Resultados de la búsqueda");

    await searchBox(page, "Buscar términos").fill("sofmax");
    await expect(list.getByRole("button", { name: "Softmax" })).toBeVisible();

    await searchBox(page, "Buscar términos").fill("dropo");
    await expect(list.getByRole("button", { name: "Dropout" })).toBeVisible();
  });

  test("shows at most 15 results", async ({ page }) => {
    await open(page, `${BASE}/`);

    // One letter is a prefix of nearly everything; the list still stops at 15.
    await searchBox(page, "Buscar términos").fill("a");

    await expect(results(page, "Resultados de la búsqueda").getByRole("button")).toHaveCount(15);
    await expect(hint(page, "15 términos")).toBeVisible();
  });

  test("Esc clears the query first, then closes the panel, then leaves the field", async ({ page }) => {
    await open(page, `${BASE}/`);
    const input = searchBox(page, "Buscar términos");
    await input.fill("softmax");
    await input.press("Enter");
    await expect(panel(page).getByRole("heading", { level: 2, name: "Softmax" })).toBeVisible();
    // Enter leaves the focus in the field, so the next keys still work on it.
    await expect(input).toBeFocused();
    await expect(input).toHaveValue("softmax");

    await page.keyboard.press("Escape");
    await expect(input).toHaveValue("");
    await expect(panel(page)).toBeVisible();
    await expect(page).toHaveURL(`${BASE}/?term=softmax`);

    await page.keyboard.press("Escape");
    await expect(panel(page)).toHaveCount(0);
    await expect(input).toBeFocused();

    await page.keyboard.press("Escape");
    await expect(input).not.toBeFocused();
  });

  test("Esc clears the query first even when the focus is not in the field", async ({ page }) => {
    await open(page, `${BASE}/`);
    const input = searchBox(page, "Buscar términos");
    await input.fill("softmax");
    await input.press("Enter");
    await expect(panel(page).getByRole("heading", { level: 2, name: "Softmax" })).toBeVisible();
    await input.blur();
    await expect(input).not.toBeFocused();

    await page.keyboard.press("Escape");
    await expect(input).toHaveValue("");
    await expect(panel(page)).toBeVisible();
    await expect(page).toHaveURL(`${BASE}/?term=softmax`);
    await expect(results(page, "Resultados de la búsqueda")).toHaveCount(0);

    await page.keyboard.press("Escape");
    await expect(panel(page)).toHaveCount(0);
  });

  test("Enter opens the top result's panel", async ({ page }) => {
    await open(page, `${BASE}/`);

    await page.keyboard.press("Control+k");
    await page.keyboard.type("atencion");
    await page.keyboard.press("Enter");

    await expect(panel(page).getByRole("heading", { level: 2, name: "Attention" })).toBeVisible();
  });

  test("opens a Term picked before the graph has loaded", async ({ page }) => {
    // Hold back the explorer's Term list: the search index is ready, the explorer is not.
    let release = () => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    await page.route(`${BASE}/data/es.json`, async (route) => {
      await held;
      await route.continue();
    });
    await open(page, `${BASE}/`);

    await searchBox(page, "Buscar términos").fill("softmax");
    await results(page, "Resultados de la búsqueda").getByRole("button", { name: "Softmax" }).click();
    await expect(panel(page)).toHaveCount(0);
    release();

    await expect(panel(page).getByRole("heading", { level: 2, name: "Softmax" })).toBeVisible();
    await expect(page).toHaveURL(`${BASE}/?q=softmax&term=softmax`);
  });
});

test.describe("search (English)", () => {
  test("filters Terms by name and definition in English", async ({ page }) => {
    await open(page, `${BASE}/en/`);

    await searchBox(page, "Search Terms").fill("weighted average");

    await expect(status(page)).toHaveText(/^\d+ terms?: /);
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

    await expect(status(page)).toHaveText("no results");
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
    await expect(status(page)).toHaveText("no results");

    await searchBox(page, "Search Terms").fill("weighted");
    await expect(results(page, "Search results").getByRole("button", { name: /^Attention/ })).toBeVisible();

    await page.getByRole("link", { name: "Español" }).click();
    await expect(page).toHaveURL(`${BASE}/?q=weighted`);
    await expect(status(page)).toHaveText("sin resultados");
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
      expect(index.find((record) => record.slug === "attention")?.name).toBe("Attention");
    }
  });
});
