import { expect, test } from "@playwright/test";
import { listedHeadings, listedSlugs, panel } from "./graph-helpers.ts";
import { BASE } from "./helpers.ts";

// The panel's per-Term JSON loads when the Term is opened. While it loads (or if it fails), the sheet
// must show that Term — its name from the index and the way to its page — never the previous Term.
// Desktop viewport: this is the slide-over panel, reused across Terms as the reader pages with ←/→.
test.use({ reducedMotion: "reduce" });

{}test.describe("panel content loading", () => {
  test("paging to an uncached Term shows its own name while its JSON is held, never the old Term", async ({ page }) => {
    await page.goto(`${BASE}/?term=attention`);
    await expect(panel(page).getByRole("heading", { level: 2, name: "Attention" })).toBeVisible();
    const slugs = await listedSlugs(page);
    const names = await listedHeadings(page).allTextContents();
    const at = slugs.indexOf("attention");
    const nextSlug = slugs[at + 1]!;
    const nextName = names[at + 1]!;

    // Hold every per-Term fetch from now on: the next Term's JSON cannot arrive.
    let release = () => {};
    const gate = new Promise<void>((resolve) => (release = resolve));
    await page.route(/\/data\/es\/terms\/[^/]+\.json$/, async (route) => {
      await gate;
      await route.continue();
    });

    await page.keyboard.press("ArrowRight");
    await expect(page).toHaveURL(`${BASE}/?term=${nextSlug}`);

    // The bar (position counter) and the body name agree on the NEW Term while it loads…
    await expect(panel(page).getByText(`${String(at + 2).padStart(2, "0")} / ${slugs.length}`)).toBeVisible();
    await expect(panel(page).getByRole("heading", { level: 2 })).toHaveText(nextName);
    // …and nothing of the old Term lingers: no old heading, no Share/Copy acting on stale content.
    await expect(panel(page).getByRole("heading", { level: 2, name: "Attention", exact: true })).toHaveCount(0);
    await expect(panel(page).locator(".panel-blocks")).toHaveCount(0);
    await expect(panel(page).getByRole("button", { name: "Compartir" })).toHaveCount(0);

    release();
    await expect(panel(page).locator(".panel-blocks")).toBeVisible();
    await expect(panel(page).getByRole("heading", { level: 2 })).toHaveText(nextName);
  });

  test("a failed Term fetch still shows the Term's name and its full-entry link", async ({ page }) => {
    await page.route(/\/data\/es\/terms\/[^/]+\.json$/, (route) => route.abort());
    await page.goto(`${BASE}/?term=attention`);

    await expect(panel(page).getByRole("heading", { level: 2, name: "Attention" })).toBeVisible();
    const full = panel(page).getByRole("link", { name: "Leer entrada completa" });
    await expect(full).toBeVisible();
    await expect(full).toHaveAttribute("href", `${BASE}/terms/attention/`);
    await expect(panel(page).locator(".panel-blocks")).toHaveCount(0);
  });
});
