import { readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { buildSite, copyFixture, FIXTURE, scratchDir } from "./helpers.ts";

test.describe("build", () => {
  test.describe.configure({ timeout: 120_000 });
  test("fails, naming the file and the problem, when the content is invalid", async () => {
    const content = await copyFixture();
    await rm(join(content, "terms", "attention", "en.mdx"));

    const build = await buildSite(content, join(await scratchDir(), "dist"));

    expect(build.ok).toBe(false);
    expect(build.output).toContain("terms/attention/en.mdx");
    expect(build.output).toContain("Missing English (en) version of the Term");
  });

  test("groups Terms by Section in Section order and links Term mentions", async ({ page }) => {
    const out = join(await scratchDir(), "dist");
    const build = await buildSite(FIXTURE, out);
    expect(build.ok, build.output).toBe(true);

    await page.setContent(await readFile(join(out, "en", "index.html"), "utf8"));

    // Section order from sections.yaml (Fundamentals, Regularization, Attention), not alphabetical.
    await expect(page.getByRole("heading", { level: 2 })).toHaveText([
      "Fundamentals",
      "Regularization",
      "Attention & Transformers",
    ]);
    await expect(page.getByRole("heading", { level: 3 })).toHaveText(["Softmax", "Dropout", "Attention"]);

    const attention = page.getByRole("article", { name: "Attention" });
    await expect(attention.getByRole("link", { name: "softmax" })).toHaveAttribute("href", "#softmax");
  });

  test("builds a page for every Term in both languages, with the Term's name and short definition in the head", async ({ page }) => {
    const out = join(await scratchDir(), "dist");
    const build = await buildSite(FIXTURE, out);
    expect(build.ok, build.output).toBe(true);

    for (const slug of ["softmax", "dropout", "attention"]) {
      await readFile(join(out, "terms", slug, "index.html"), "utf8");
      await readFile(join(out, "en", "terms", slug, "index.html"), "utf8");
    }

    await page.setContent(await readFile(join(out, "en", "terms", "attention", "index.html"), "utf8"));
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Attention");
    await expect(page.locator('link[rel="alternate"]')).toHaveCount(2);
    await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", /.+/);
  });
});
