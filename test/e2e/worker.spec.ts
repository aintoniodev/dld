import { expect, test, type APIResponse } from "@playwright/test";
import { BASE } from "./helpers.ts";

// Seam 2 against the real Worker (`wrangler dev` serving the production build, see playwright.config.ts).
// Proxied responses don't pick up aintonio.dev's `_headers`, so every response must carry its own.

/** Reads one directive out of a Content-Security-Policy header, e.g. `directive(csp, "style-src")`. */
function directive(csp: string, name: string): string[] {
  const found = csp.split(";").map((part) => part.trim().split(/\s+/)).find(([key]) => key === name);
  return found ? found.slice(1) : [];
}

function expectSecurityHeaders(response: APIResponse) {
  const headers = response.headers();
  const csp = headers["content-security-policy"] ?? "";

  expect(csp, "Content-Security-Policy").not.toBe("");
  expect(directive(csp, "default-src")).toEqual(["'none'"]);
  expect(directive(csp, "frame-ancestors")).toEqual(["'none'"]);
  expect(directive(csp, "object-src")).toEqual(["'none'"]);
  expect(directive(csp, "base-uri")).toEqual(["'self'"]);
  // KaTeX writes inline `style=` attributes; nothing else may be inline.
  expect(directive(csp, "style-src")).toEqual(["'self'", "'unsafe-inline'"]);
  expect(directive(csp, "script-src")).toEqual(["'self'"]);
  // Nothing cross-origin.
  expect(csp).not.toMatch(/https?:|\*/);

  expect(headers["strict-transport-security"]).toMatch(/^max-age=\d{7,}/);
  expect(headers["x-content-type-options"]).toBe("nosniff");
  expect(headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");
  expect(headers["x-frame-options"]).toBe("DENY");
  expect(headers["permissions-policy"]).toContain("camera=()");
}

test.describe("security headers", () => {
  test("are on every kind of response: pages, stylesheets, scripts, fonts, redirects and 404s", async ({ page, request }) => {
    // Collect real asset URLs from the page rather than guessing hashed file names.
    await page.goto(`${BASE}/`);
    const assets = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLLinkElement | HTMLScriptElement>("link[rel=stylesheet], script[src]")].map((el) =>
        "href" in el ? el.href : el.src,
      ),
    );
    const fontUrl = await page.evaluate(async () => {
      const css = await Promise.all(
        [...document.querySelectorAll<HTMLLinkElement>("link[rel=stylesheet]")].map((l) => fetch(l.href).then((r) => r.text())),
      );
      const match = css.join("\n").match(/url\(([^)]+\.woff2)\)/);
      return match ? new URL(match[1]!.replace(/["']/g, ""), document.baseURI).href : "";
    });
    expect(assets.length).toBeGreaterThan(1);
    expect(fontUrl).not.toBe("");

    const urls = [`${BASE}/`, `${BASE}/en/`, `${BASE}/terms/attention/`, `${BASE}/en/terms/attention/`, `${BASE}/papers/`, `${BASE}/en/papers/attention-is-all-you-need/`, `${BASE}/favicon.svg`, ...assets, fontUrl, `${BASE}/does-not-exist/`, `${BASE}`];
    for (const url of urls) {
      const response = await request.get(url, { maxRedirects: 0 });
      expectSecurityHeaders(response);
    }
  });

  test("the CSP lets KaTeX render with no violations, and a page has no inline scripts", async ({ page }) => {
    await page.addInitScript(() => {
      (window as unknown as { __violations: string[] }).__violations = [];
      document.addEventListener("securitypolicyviolation", (e) =>
        (window as unknown as { __violations: string[] }).__violations.push(`${e.violatedDirective} ${e.blockedURI}`),
      );
    });
    const consoleErrors: string[] = [];
    page.on("console", (message) => message.type() === "error" && consoleErrors.push(message.text()));

    await page.goto(`${BASE}/`, { waitUntil: "networkidle" });

    // The formula really is on the page and carries KaTeX's inline styles...
    const formula = page.getByRole("article", { name: "Gradient descent", exact: true }).getByRole("group", { name: "Fórmula" });
    await expect(formula.locator(".katex-html")).toBeVisible();
    const inlineStyled = formula.locator(".katex [style]").first();
    await expect(inlineStyled).toBeAttached();
    // ...and the browser applied them under the CSP instead of dropping them.
    const applied = await inlineStyled.evaluate((el) => {
      const declared = (el as HTMLElement).style;
      return declared.length > 0 && [...Array(declared.length).keys()].every((i) => {
        const prop = declared.item(i);
        return getComputedStyle(el).getPropertyValue(prop) !== "";
      });
    });
    expect(applied).toBe(true);

    expect(await page.evaluate(() => (window as unknown as { __violations: string[] }).__violations)).toEqual([]);
    expect(consoleErrors).toEqual([]);
    expect(await page.locator("script:not([src])").count()).toBe(0);
  });
});

test.describe("routing under the base path", () => {
  test("serves a 404 page, with a 404 status, for unknown paths", async ({ page, request }) => {
    for (const path of [`${BASE}/nope/`, `${BASE}/nope/deeper/page/`, `${BASE}/_astro/missing.js`, `${BASE}/en/nope/`]) {
      const response = await request.get(path, { maxRedirects: 0 });
      expect(response.status(), path).toBe(404);
    }

    const response = await page.goto(`${BASE}/nope/`);
    expect(response?.status()).toBe(404);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Página no encontrada");
    await expect(page.getByRole("link", { name: "Words for the Singularity" }).first()).toHaveAttribute("href", `${BASE}/`);
  });

  test("answers outside the base path with a 404, except the bare root", async ({ request }) => {
    // Behind aintonio.dev's proxy, paths outside the base path belong to aintonio.dev itself.
    test.skip(!!process.env.E2E_BASE_URL, "proxied origin");
    expect((await request.get("/other/", { maxRedirects: 0 })).status()).toBe(404);
    expect((await request.get("/index.html", { maxRedirects: 0 })).status()).toBe(404);

    const root = await request.get("/", { maxRedirects: 0 });
    expect(root.status()).toBe(308);
    expect(root.headers()["location"]).toBe(`${BASE}/`);
  });

  test("redirects the former path to the same page, in one step and with its query", async ({ page, request }) => {
    for (const [from, to] of [
      ["", "/"],
      ["/", "/"],
      ["/?term=attention", "/?term=attention"],
      ["/en/terms/attention", "/en/terms/attention/"],
      ["/data/terms.json", "/data/terms.json"],
    ] as const) {
      const response = await request.get(`/deeplearningdictionary${from}`, { maxRedirects: 0 });
      expect(response.status(), from).toBe(308);
      expect(response.headers()["location"], from).toBe(`${BASE}${to}`);
      expectSecurityHeaders(response);
    }

    await page.goto("/deeplearningdictionary/en/terms/attention/");
    await expect(page).toHaveURL(`${BASE}/en/terms/attention/`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Attention");
  });

  test("redirects a missing trailing slash and keeps the base path and query in the Location", async ({ request }) => {
    for (const [from, to] of [
      [BASE, `${BASE}/`],
      [`${BASE}/en`, `${BASE}/en/`],
      [`${BASE}/en?term=attention`, `${BASE}/en/?term=attention`],
    ] as const) {
      const response = await request.get(from, { maxRedirects: 0 });
      expect(response.status(), from).toBe(308);
      expect(response.headers()["location"], from).toBe(to);
    }
  });

  test("redirects a dotted, extension-less path to its trailing-slash form, but serves real assets as files", async ({ page, request }) => {
    // A segment with a dot is not necessarily a file: `v1.0` is Term-like, `.js` is an asset.
    for (const [from, to] of [
      [`${BASE}/terms/v1.0`, `${BASE}/terms/v1.0/`],
      [`${BASE}/terms/v1.0?term=attention`, `${BASE}/terms/v1.0/?term=attention`],
    ] as const) {
      const response = await request.get(from, { maxRedirects: 0 });
      expect(response.status(), from).toBe(308);
      expect(response.headers()["location"], from).toBe(to);
    }

    // Real assets are served as files, never redirected.
    await page.goto(`${BASE}/`);
    const script = await page.evaluate(() => document.querySelector<HTMLScriptElement>("script[src]")?.src ?? "");
    for (const url of [script, `${BASE}/favicon.svg`]) {
      const response = await request.get(url, { maxRedirects: 0 });
      expect(response.status(), url).toBe(200);
    }
  });

  test("caches fingerprinted assets for a year and revalidates pages", async ({ page, request }) => {
    await page.goto(`${BASE}/`);
    const script = await page.evaluate(() => document.querySelector<HTMLScriptElement>('script[src*="/_astro/"]')?.src ?? "");
    expect(new URL(script).pathname).toContain("/_astro/");

    expect((await request.get(script)).headers()["cache-control"]).toBe("public, max-age=31536000, immutable");
    expect((await request.get(`${BASE}/`)).headers()["cache-control"]).toContain("must-revalidate");
  });
});
