import { expect, test } from "@playwright/test";
import { BASE } from "./helpers.ts";

test.describe("language toggle", () => {
  test("switches the content between Spanish and English", async ({ page }) => {
    await page.goto(`${BASE}/`);
    await expect(page.locator("html")).toHaveAttribute("lang", "es");
    await expect(page.getByRole("link", { name: "Español" })).toHaveAttribute("aria-current", "page");

    await page.getByRole("link", { name: "English" }).click();

    await expect(page).toHaveURL(`${BASE}/en/`);
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    const term = page.getByRole("region", { name: "Training & Optimization" }).getByRole("article", { name: "Gradient descent", exact: true });
    await expect(term).toContainText("Repeatedly nudges a model's parameters");
    await expect(term).toContainText("Gradient descent trains a model");

    await page.getByRole("link", { name: "Español" }).click();
    await expect(page).toHaveURL(`${BASE}/`);
    await expect(page.locator("html")).toHaveAttribute("lang", "es");
  });

  test("remembers the choice when the reader comes back to the site", async ({ page }) => {
    await page.goto(`${BASE}/`);
    await page.getByRole("link", { name: "English" }).click();
    await expect(page).toHaveURL(`${BASE}/en/`);

    await page.goto(`${BASE}/`);
    await expect(page).toHaveURL(`${BASE}/en/`);
    await expect(page.locator("html")).toHaveAttribute("lang", "en");

    await page.getByRole("link", { name: "Español" }).click();
    await page.goto(`${BASE}/`);
    await expect(page).toHaveURL(`${BASE}/`);
    await expect(page.locator("html")).toHaveAttribute("lang", "es");
  });

  test("keeps the reader's place in the page when it applies a remembered language", async ({ page }) => {
    await page.goto(`${BASE}/`);
    await page.getByRole("link", { name: "English" }).click();

    await page.goto(`${BASE}/#gradient-descent`);

    await expect(page).toHaveURL(`${BASE}/en/#gradient-descent`);
  });

  test("a direct link to the English page is not overridden by a remembered Spanish choice", async ({ page }) => {
    await page.goto(`${BASE}/`);
    await page.getByRole("link", { name: "Español" }).click();

    await page.goto(`${BASE}/en/`);

    await expect(page).toHaveURL(`${BASE}/en/`);
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
  });
});
