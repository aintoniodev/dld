import { expect, test } from "@playwright/test";
import { BASE } from "./helpers.ts";

for (const { path, nav, link, heading, term } of [
  { path: "", nav: "Principal", link: "Guía", heading: "No puedes pedir lo que no puedes imaginar", term: "/terms/perplexity/" },
  { path: "/en", nav: "Main", link: "Guide", heading: "You cannot ask for what you cannot imagine", term: "/en/terms/perplexity/" },
]) {
  test.describe(`how it works ${path || "/es"}`, () => {
    test("is reachable from the header and shows a Spell from the dictionary", async ({ page }) => {
      await page.goto(`${BASE}${path}/papers/`);
      await page.getByRole("navigation", { name: nav }).getByRole("link", { name: link }).click();
      await expect(page).toHaveURL(`${BASE}${path}/how-it-works/`);
      await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
      await expect(page.getByRole("navigation", { name: nav }).getByRole("link", { name: link })).toHaveAttribute("aria-current", "page");

      // The fixture dictionary's only Spell: its first vague phrase and its Terms, linked to their pages.
      await expect(page.getByText("«which model is better»")).toBeVisible();
      await expect(page.locator(".how-example dt a").first()).toHaveAttribute("href", `${BASE}${term}`);
      await expect(page.locator(".how-page")).not.toContainText(/\{\w+\}/);
    });

    test("fits a 320px-wide phone", async ({ page }) => {
      await page.setViewportSize({ width: 320, height: 568 });
      await page.goto(`${BASE}${path}/how-it-works/`);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
    });
  });
}

test.describe("header on touch phones", () => {
  test.use({ hasTouch: true, isMobile: true });

  for (const width of [320, 360, 375, 412]) {
    test(`fits ${width}px, with every page, the other language and the settings in reach`, async ({ page }) => {
      await page.setViewportSize({ width, height: 700 });
      await page.goto(`${BASE}/how-it-works/`);
      const header = page.getByRole("banner");
      await expect(header.getByRole("button", { name: "Ajustes" })).toBeVisible();
      for (const name of ["Diccionario", "Artículos", "Guía", "English"]) await expect(header.getByRole("link", { name })).toBeVisible();
      const rights = await header.locator("a:visible, button:visible").evaluateAll((all) => all.map((el) => el.getBoundingClientRect().right));
      expect(Math.max(...rights)).toBeLessThanOrEqual(width);
    });
  }
});
