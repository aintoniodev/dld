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
    test("the feed has one item per Paper, with title, authors, year and date added", async ({ page }) => {
      await page.goto(`${prefix}/papers/`);

      await expect(page.locator("html")).toHaveAttribute("lang", lang);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(list);

      const items = page.getByRole("article");
      await expect(items).toHaveCount(1);
      const item = items.first();
      await expect(item.getByRole("heading", { name: "Attention Is All You Need" })).toBeVisible();
      await expect(item.getByRole("link", { name: "Attention Is All You Need" })).toHaveAttribute(
        "href",
        `${prefix}/papers/${PAPER}/`,
      );
      await expect(item).toContainText("Ashish Vaswani");
      await expect(item).toContainText("Illia Polosukhin");
      await expect(item).toContainText("2017");
      await expect(item).toContainText("2026-11-24");
      await expect(item.getByRole("link", { name: read })).toHaveAttribute("href", "https://arxiv.org/abs/1706.03762");
    });

    test("each feed item's Term pills link to the Term pages", async ({ page }) => {
      await page.goto(`${prefix}/papers/`);

      const pills = page.getByRole("article").first().getByRole("list", { name: terms });
      await expect(pills.getByRole("link")).toHaveText(TERMS);
      for (const name of TERMS) {
        await expect(pills.getByRole("link", { name, exact: true })).toHaveAttribute("href", `${prefix}/terms/${slugOf(name)}/`);
      }

      await pills.getByRole("link", { name: "Transformer", exact: true }).click();
      await expect(page).toHaveURL(`${prefix}/terms/transformer/`);
    });

    test("a Paper page links to its canonical URL and to the Term page of each of its Terms", async ({ page }) => {
      await page.goto(`${prefix}/papers/`);
      await page.getByRole("link", { name: "Attention Is All You Need" }).click();

      await expect(page).toHaveURL(`${prefix}/papers/${PAPER}/`);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Attention Is All You Need");
      await expect(page.getByRole("link", { name: read })).toHaveAttribute("href", "https://arxiv.org/abs/1706.03762");

      const section = page.getByRole("region", { name: terms });
      await expect(section.getByRole("link")).toHaveText(TERMS);
      for (const name of TERMS) {
        await expect(section.getByRole("link", { name, exact: true })).toHaveAttribute("href", `${prefix}/terms/${slugOf(name)}/`);
      }

      await section.getByRole("link", { name: "Transformer", exact: true }).click();
      await expect(page).toHaveURL(`${prefix}/terms/transformer/`);
    });

    test("a Paper page keeps the look of the dictionary: its theme background and fonts", async ({ page }) => {
      await page.addInitScript(() => localStorage.setItem("dld-theme", "dark"));
      await page.goto(`${prefix}/papers/${PAPER}/`);

      expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe("rgb(7, 7, 7)");
      expect(await page.evaluate(() => getComputedStyle(document.querySelector("h1")!).fontFamily)).toContain("Bricolage Grotesque");
    });
  });
}

const slugOf = (name: string) => name.toLowerCase().replaceAll(" ", "-");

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
