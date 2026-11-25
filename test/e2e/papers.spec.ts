import { expect, test } from "@playwright/test";
import { BASE } from "./helpers.ts";

const PAPER = "attention-is-all-you-need";
const TERMS = [
  "Attention",
  "Encoder-decoder",
  "Layer normalization",
  "Learning rate",
  "Multi-head attention",
  "Positional encoding",
  "Self-attention",
  "Transformer",
];

const LANGUAGES = [
  { lang: "es", prefix: BASE, list: "Artículos", terms: "Términos", read: "Leer el artículo" },
  { lang: "en", prefix: `${BASE}/en`, list: "Papers", terms: "Terms", read: "Read the Paper" },
] as const;

for (const { lang, prefix, list, terms, read } of LANGUAGES) {
  test.describe(`papers (${lang})`, () => {
    test("the list shows title, authors, year and date added for every Paper", async ({ page }) => {
      await page.goto(`${prefix}/papers/`);

      await expect(page.locator("html")).toHaveAttribute("lang", lang);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(list);

      const row = page.getByRole("row", { name: /Attention Is All You Need/ });
      await expect(row.getByRole("link", { name: "Attention Is All You Need" })).toHaveAttribute(
        "href",
        `${prefix}/papers/${PAPER}/`,
      );
      await expect(row).toContainText("Ashish Vaswani");
      await expect(row).toContainText("Illia Polosukhin");
      await expect(row).toContainText("2017");
      await expect(row).toContainText("2026-11-24");
    });

    test("a Paper page links to its canonical URL and back to each of its Terms", async ({ page }) => {
      await page.goto(`${prefix}/papers/`);
      await page.getByRole("link", { name: "Attention Is All You Need" }).click();

      await expect(page).toHaveURL(`${prefix}/papers/${PAPER}/`);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Attention Is All You Need");
      await expect(page.getByRole("link", { name: read })).toHaveAttribute("href", "https://arxiv.org/abs/1706.03762");

      const section = page.getByRole("region", { name: terms });
      await expect(section.getByRole("link")).toHaveText(TERMS);
      for (const name of TERMS) {
        const slug = name.toLowerCase().replaceAll(" ", "-");
        await expect(section.getByRole("link", { name, exact: true })).toHaveAttribute("href", `${prefix}/?term=${slug}`);
      }

      await section.getByRole("link", { name: "Transformer", exact: true }).click();
      await expect(page).toHaveURL(`${prefix}/?term=transformer`);
    });
  });
}

test.describe("papers navigation", () => {
  test("the language toggle keeps the reader on the same page", async ({ page }) => {
    await page.goto(`${BASE}/papers/${PAPER}/`);

    await page.getByRole("link", { name: "English" }).click();
    await expect(page).toHaveURL(`${BASE}/en/papers/${PAPER}/`);
    await expect(page.locator("html")).toHaveAttribute("lang", "en");

    await page.getByRole("link", { name: "Español" }).click();
    await expect(page).toHaveURL(`${BASE}/papers/${PAPER}/`);
  });

  test("the papers list is reachable from the dictionary page, in either language", async ({ page }) => {
    await page.goto(`${BASE}/`);
    await page.getByRole("navigation", { name: "Principal" }).getByRole("link", { name: "Artículos" }).click();
    await expect(page).toHaveURL(`${BASE}/papers/`);

    await page.getByRole("link", { name: "English" }).click();
    await expect(page).toHaveURL(`${BASE}/en/papers/`);
    await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Dictionary" }).click();
    await expect(page).toHaveURL(`${BASE}/en/`);
  });

  test("loads without failed requests, all under the base path", async ({ page }) => {
    const bad: string[] = [];
    page.on("response", (r) => {
      const { pathname } = new URL(r.url());
      if (r.status() >= 400 || !pathname.startsWith(`${BASE}/`)) bad.push(`${r.status()} ${r.url()}`);
    });
    for (const path of [`${BASE}/papers/`, `${BASE}/en/papers/${PAPER}/`]) {
      await page.goto(path, { waitUntil: "networkidle" });
      expect(await page.locator("script:not([src])").count()).toBe(0);
    }
    expect(bad).toEqual([]);
  });
});
