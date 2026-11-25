import { expect, test, type Page } from "@playwright/test";
import { BASE } from "./helpers.ts";

const PAGES = [`${BASE}/`, `${BASE}/en/`, `${BASE}/terms/attention/`, `${BASE}/en/terms/attention/`, `${BASE}/papers/`, `${BASE}/en/papers/attention-is-all-you-need/`];

/** Records every request a page makes and how it ended. */
function trackRequests(page: Page) {
  const requests: { url: URL; status: number | "failed" }[] = [];
  page.on("response", (response) => requests.push({ url: new URL(response.url()), status: response.status() }));
  page.on("requestfailed", (request) => requests.push({ url: new URL(request.url()), status: "failed" }));
  return requests;
}

for (const path of PAGES) {
  test.describe(path, () => {
    test("loads every asset, all of them under the base path", async ({ page }) => {
      const requests = trackRequests(page);
      await page.goto(path, { waitUntil: "networkidle" });

      expect(requests.filter((r) => r.status === "failed" || r.status >= 400)).toEqual([]);
      expect(requests.filter((r) => !r.url.pathname.startsWith(`${BASE}/`))).toEqual([]);

      // Guard against a vacuous pass: the page really did pull in its stylesheet, script and KaTeX font.
      const loaded = requests.map((r) => r.url.pathname);
      expect(loaded.some((p) => p.endsWith(".css"))).toBe(true);
      expect(loaded.some((p) => p.endsWith(".js"))).toBe(true);
      expect(loaded.some((p) => p.endsWith(".woff2"))).toBe(true);
    });

    test("points every link and asset reference at the base path", async ({ page }) => {
      await page.goto(path);

      const references = await page.evaluate(() =>
        [...document.querySelectorAll("[href], [src]")].map((el) => el.getAttribute("href") ?? el.getAttribute("src") ?? ""),
      );
      const internal = references.filter((ref) => !ref.startsWith("#") && !/^https?:\/\//.test(ref));
      expect(internal.length).toBeGreaterThan(0);
      expect(internal.filter((ref) => !ref.startsWith(`${BASE}/`))).toEqual([]);
    });

    test("has no inline scripts, which the Worker's CSP will not allow", async ({ page }) => {
      await page.goto(path);

      expect(await page.locator("script:not([src])").count()).toBe(0);
    });
  });
}
