import { expect, test } from "@playwright/test";

const BASE = "/deeplearningdictionary";

test.describe("dictionary page", () => {
  test("lists every Term under its Section, in Spanish by default", async ({ page }) => {
    await page.goto(`${BASE}/`);

    await expect(page.locator("html")).toHaveAttribute("lang", "es");

    const section = page.getByRole("region", { name: "Entrenamiento y optimización" });
    const term = section.getByRole("article", { name: "Gradient descent", exact: true });
    await expect(term).toBeVisible();
    await expect(term).toContainText("Mueve los parámetros de un modelo");
    await expect(term).toContainText("El descenso de gradiente (gradient descent) entrena un modelo");
  });
});

test.describe("formulas", () => {
  test("are rendered by KaTeX at build time, with no JavaScript needed", async ({ browser }) => {
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();
    await page.goto(`${BASE}/`);

    const formula = page.getByRole("article", { name: "Gradient descent", exact: true }).getByRole("group", { name: "Fórmula" });
    await expect(formula.locator(".katex-html")).toBeVisible();
    await expect(formula.locator("annotation")).toHaveText("\\theta \\leftarrow \\theta - \\eta \\, \\nabla_\\theta \\mathcal{L}(\\theta)");
    await context.close();
  });
});
