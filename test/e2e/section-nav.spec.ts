import { expect, test } from "@playwright/test";
import { BASE_PATH as BASE } from "../../playwright.config.ts";

test("the Section index jumps to a Section of the text list and marks it as current", async ({ page }) => {
  await page.goto(`${BASE}/en/`);
  const link = page.getByRole("navigation", { name: "All Terms, as text" }).getByRole("link", { name: "Regularization" });
  await link.click();
  await expect(page.getByRole("heading", { level: 2, name: "Regularization" })).toBeInViewport();
  await expect(page.locator("[data-section-nav] a[aria-current]")).toHaveText(/Regularization/);
});

test("a Term page's Section name leads to that Section of the text list", async ({ page }) => {
  await page.goto(`${BASE}/en/terms/attention/`);
  await page.locator(".term-page-section").click();
  await expect(page).toHaveURL(/\/en\/#section-/);
  await expect(page.locator(".term-section:target h2")).toBeInViewport();
});
