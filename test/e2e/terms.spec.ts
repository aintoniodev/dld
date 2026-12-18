import { expect, test, type Page } from "@playwright/test";
import { listedSlugs } from "./graph-helpers.ts";
import { BASE } from "./helpers.ts";

// Term pages: /terms/<slug>/ and /en/terms/<slug>/, against the real content.
test.use({ reducedMotion: "reduce", permissions: ["clipboard-read", "clipboard-write"] });

const LANGUAGES = [
  {
    code: "es",
    path: "",
    other: "en",
    otherPath: "/en",
    otherName: "English",
    intuition: "Intuición",
    heard: "Se oye por ahí",
    check: "Check",
    spells: "Spells",
    avoid: "Ojo con",
    connects: "Conecta con",
    papers: "Artículos",
    sources: "Fuentes",
    graph: "Ver en el grafo",
    nav: "Navegación entre términos",
    previous: "Término anterior",
    next: "Término siguiente",
    share: "Compartir",
    copy: "Copiar como Markdown",
    linkCopied: "Enlace copiado",
    markdownCopied: "Markdown copiado",
    full: "Leer entrada completa",
    shortStart: "Permite que cada posición",
  },
  {
    code: "en",
    path: "/en",
    other: "es",
    otherPath: "",
    otherName: "Español",
    intuition: "Intuition",
    heard: "Heard in the wild",
    check: "Check",
    spells: "Spells",
    avoid: "Avoid",
    connects: "Connects to",
    papers: "Papers",
    sources: "Sources",
    graph: "View in the graph",
    nav: "Term navigation",
    previous: "Previous Term",
    next: "Next Term",
    share: "Share",
    copy: "Copy as Markdown",
    linkCopied: "Link copied",
    markdownCopied: "Markdown copied",
    full: "Read full entry",
    shortStart: "Lets each position",
  },
] as const;

/** Term slugs in dictionary order, read from the accessible text list on the home page. */
async function homeSlugs(page: Page): Promise<string[]> {
  await page.goto(`${BASE}/`);
  return listedSlugs(page);
}

const panel = (page: Page) => page.getByRole("complementary");
const clipboard = (page: Page) => page.evaluate(() => navigator.clipboard.readText());

for (const lang of LANGUAGES) {
  const url = (slug: string) => `${BASE}${lang.path}/terms/${slug}/`;

  test.describe(`${lang.code}: Term page`, () => {
    test("is built for every Term", async ({ page, request }) => {
      const slugs = await homeSlugs(page);
      expect(slugs.length).toBeGreaterThan(10);
      const statuses = await Promise.all(slugs.map(async (slug) => (await request.get(url(slug), { maxRedirects: 0 })).status()));
      expect(statuses.filter((status) => status !== 200)).toEqual([]);
    });

    test.describe("without JavaScript", () => {
      test.use({ javaScriptEnabled: false });

      test("shows the Term's blocks, with the formula rendered", async ({ page }) => {
        await page.goto(url("attention"));

        await expect(page.getByRole("heading", { level: 1, name: "Attention" })).toBeVisible();
        await expect(page.getByText("Attention & Transformers")).toBeVisible();
        await expect(page.getByText(lang.shortStart).first()).toBeVisible();
        await expect(page.locator(".katex").first()).toBeVisible();
        await expect(page.getByRole("heading", { level: 2, name: lang.intuition })).toBeVisible();
        await expect(page.getByRole("heading", { level: 2, name: lang.heard })).toBeVisible();
        await expect(page.getByRole("heading", { level: 2, name: lang.avoid })).toBeVisible();
        await expect(page.getByRole("heading", { level: 2, name: lang.connects })).toBeVisible();
        await expect(page.getByRole("navigation", { name: lang.connects }).getByRole("link", { name: "Softmax" })).toHaveAttribute("href", url("softmax"));
        await expect(page.getByRole("heading", { level: 2, name: lang.papers })).toBeVisible();
        await expect(page.getByRole("link", { name: /Attention Is All You Need/ })).toBeVisible();
        const sources = page.getByRole("heading", { level: 2, name: lang.sources });
        await expect(sources).toBeVisible();
        const source = page.getByRole("link", { name: "The Illustrated Transformer" });
        await expect(source).toHaveAttribute("href", "https://jalammar.github.io/illustrated-transformer/");
        await expect(source).toHaveAttribute("rel", "noopener");
        expect((await sources.boundingBox())!.y).toBeGreaterThan((await page.getByRole("heading", { level: 2, name: lang.papers }).boundingBox())!.y);
      });

      test("shows the Check after Heard in the wild, and the Spells the Term is cast in with links to its sibling Terms", async ({ page }) => {
        await page.goto(url("perplexity"));

        const check = page.getByRole("heading", { level: 2, name: lang.check, exact: true });
        await expect(check).toBeVisible();
        await expect(check.locator("xpath=following-sibling::div[1]")).toContainText(lang.code === "es" ? "mismo texto de validación" : "same held-out text");
        const heard = await page.getByRole("heading", { level: 2, name: lang.heard }).boundingBox();
        expect(heard!.y).toBeLessThan((await check.boundingBox())!.y);

        await expect(page.getByRole("heading", { level: 2, name: lang.spells, exact: true })).toBeVisible();
        const spells = page.locator(".term-page-spells");
        await expect(spells.getByText("Compare two language models")).toBeVisible();
        await expect(spells.getByRole("link", { name: "Benchmark" })).toHaveAttribute("href", url("benchmark"));
        await expect(spells.getByRole("link", { name: "Perplexity" })).toHaveCount(0);
      });

      test("shows neither Check nor Spells on a Term that has none", async ({ page }) => {
        await page.goto(url("latent-space"));

        await expect(page.getByRole("heading", { level: 1, name: "Latent space" })).toBeVisible();
        await expect(page.getByRole("heading", { level: 2, name: lang.check, exact: true })).toHaveCount(0);
        await expect(page.getByRole("heading", { level: 2, name: lang.spells, exact: true })).toHaveCount(0);
      });

      test("omits the blocks a Term doesn't have", async ({ page }) => {
        await page.goto(url("latent-space"));

        await expect(page.getByRole("heading", { level: 1, name: "Latent space" })).toBeVisible();
        await expect(page.locator(".katex")).toHaveCount(0);
        await expect(page.getByRole("heading", { level: 2, name: lang.avoid })).toHaveCount(0);
        await expect(page.getByRole("heading", { level: 2, name: lang.papers })).toHaveCount(0);
        await expect(page.getByRole("heading", { level: 2, name: lang.sources })).toHaveCount(0);
      });

      test("links a Term mentioned in the text to that Term's page", async ({ page }) => {
        await page.goto(url("attention"));

        await expect(page.getByRole("article").getByRole("link", { name: "softmax" }).first()).toHaveAttribute("href", url("softmax"));
      });
    });

    test("has the Term's name as title, its short definition as description, and hreflang alternates", async ({ page }) => {
      await page.goto(url("attention"));

      await expect(page).toHaveTitle(/^Attention/);
      const description = await page.locator('meta[name="description"]').getAttribute("content");
      expect(description).toContain(lang.shortStart);
      await expect(page.locator('link[rel="alternate"][hreflang="es"]')).toHaveAttribute("href", `https://aintonio.dev${BASE}/terms/attention/`);
      await expect(page.locator('link[rel="alternate"][hreflang="en"]')).toHaveAttribute("href", `https://aintonio.dev${BASE}/en/terms/attention/`);
    });

    test("links to the previous and next Term in Section order, and stops at the ends", async ({ page }) => {
      const slugs = await homeSlugs(page);
      const at = slugs.indexOf("attention");
      await page.goto(url("attention"));

      const nav = page.getByRole("navigation", { name: lang.nav });
      await expect(nav.getByRole("link", { name: new RegExp(lang.previous) })).toHaveAttribute("href", url(slugs[at - 1]!));
      await expect(nav.getByRole("link", { name: new RegExp(lang.next) })).toHaveAttribute("href", url(slugs[at + 1]!));

      await page.goto(url(slugs[0]!));
      await expect(page.getByRole("navigation", { name: lang.nav }).getByRole("link", { name: new RegExp(lang.previous) })).toHaveCount(0);
      await expect(page.getByRole("navigation", { name: lang.nav }).getByRole("link", { name: new RegExp(lang.next) })).toHaveAttribute("href", url(slugs[1]!));

      await page.goto(url(slugs[slugs.length - 1]!));
      await expect(page.getByRole("navigation", { name: lang.nav }).getByRole("link", { name: new RegExp(lang.next) })).toHaveCount(0);

      await page.getByRole("navigation", { name: lang.nav }).getByRole("link", { name: new RegExp(lang.previous) }).click();
      await expect(page).toHaveURL(url(slugs[slugs.length - 2]!));
    });

    test("«Ver en el grafo» opens the graph with the Term selected", async ({ page }) => {
      await page.goto(url("attention"));

      await page.getByRole("link", { name: lang.graph }).click();

      await expect(page).toHaveURL(`${BASE}${lang.path}/?term=attention`);
      await expect(panel(page).getByRole("heading", { level: 2, name: "Attention" })).toBeVisible();
    });

    test("the language toggle keeps the Term", async ({ page }) => {
      await page.goto(url("attention"));

      await page.getByRole("link", { name: lang.otherName }).click();

      await expect(page).toHaveURL(`${BASE}${lang.otherPath}/terms/attention/`);
      await expect(page.locator("html")).toHaveAttribute("lang", lang.other);
      await expect(page.getByRole("heading", { level: 1, name: "Attention" })).toBeVisible();
    });

    test("share copies the Term page's address", async ({ page }) => {
      await page.goto(url("attention"));
      const origin = new URL(page.url()).origin;

      await page.getByRole("button", { name: lang.share }).click();

      await expect(page.getByRole("status")).toHaveText(lang.linkCopied);
      expect(await clipboard(page)).toBe(`${origin}${url("attention")}`);
    });

    test("share hands the Term page's address to the native share sheet when there is one", async ({ page }) => {
      await page.addInitScript(() => {
        (navigator as unknown as { share: (data: unknown) => Promise<void> }).share = async (data) => {
          (window as unknown as { __shared: unknown }).__shared = data;
        };
      });
      await page.goto(url("attention"));

      await page.getByRole("button", { name: lang.share }).click();

      await expect.poll(() => page.evaluate(() => (window as unknown as { __shared?: unknown }).__shared)).toEqual({
        title: "Attention",
        url: `${new URL(page.url()).origin}${url("attention")}`,
      });
    });

    test("copy as Markdown puts the Term on the clipboard, with links to Term pages", async ({ page }) => {
      await page.goto(url("attention"));
      const origin = new URL(page.url()).origin;

      await page.getByRole("button", { name: lang.copy }).click();

      await expect(page.getByRole("status")).toHaveText(lang.markdownCopied);
      const markdown = await clipboard(page);
      expect(markdown.startsWith("# Attention\n")).toBe(true);
      expect(markdown).toContain(`](${origin}${url("softmax")})`);
      expect(markdown).toContain(`](${origin}${url("attention")})`);
      expect(markdown).not.toContain("?term=");
      expect(markdown).not.toContain("[[");
    });

    test("copy as Markdown includes the Check", async ({ page }) => {
      await page.goto(url("perplexity"));

      await page.getByRole("button", { name: lang.copy }).click();

      await expect(page.getByRole("status")).toHaveText(lang.markdownCopied);
      const markdown = await clipboard(page);
      expect(markdown).toContain("\n## Check\n\n");
      expect(markdown.indexOf("## Check")).toBeGreaterThan(markdown.indexOf(`## ${lang.heard}`));
    });

    test("has no inline scripts and nothing blocked by the CSP", async ({ page }) => {
      const violations: string[] = [];
      page.on("console", (message) => {
        if (/Content Security Policy/i.test(message.text()) || message.type() === "error") violations.push(message.text());
      });
      await page.goto(url("attention"));
      await page.getByRole("button", { name: lang.share }).click();
      await expect(page.getByRole("status")).toHaveText(lang.linkCopied);

      expect(await page.locator("script:not([src])").count()).toBe(0);
      expect(violations).toEqual([]);
    });
  });

  test.describe(`${lang.code}: from the home page`, () => {
    test("each Term heading in the text list links to its page, and links in definitions stay in the page", async ({ page }) => {
      await page.goto(`${BASE}${lang.path}/`);
      const article = page.getByRole("article", { name: "Attention", exact: true });

      await expect(article.getByRole("heading", { level: 3 }).getByRole("link", { name: "Attention" })).toHaveAttribute("href", url("attention"));
      await expect(article.getByRole("link", { name: "softmax" })).toHaveAttribute("href", "#softmax");
    });

    test("the panel's «Leer entrada completa» opens the Term page", async ({ page }) => {
      await page.goto(`${BASE}${lang.path}/?term=attention`);

      await panel(page).getByRole("link", { name: lang.full }).click();

      await expect(page).toHaveURL(url("attention"));
      await expect(page.getByRole("heading", { level: 1, name: "Attention" })).toBeVisible();
    });

    test("the panel's share and copy use the Term page address", async ({ page }) => {
      await page.goto(`${BASE}${lang.path}/?q=ignored&term=attention`);
      const origin = new URL(page.url()).origin;

      await panel(page).getByRole("button", { name: lang.share }).click();
      await expect(panel(page).getByRole("status")).toHaveText(lang.linkCopied);
      expect(await clipboard(page)).toBe(`${origin}${url("attention")}`);

      await panel(page).getByRole("button", { name: lang.copy }).click();
      await expect(panel(page).getByRole("status")).toHaveText(lang.markdownCopied);
      const markdown = await clipboard(page);
      expect(markdown).toContain(`](${origin}${url("softmax")})`);
      expect(markdown).not.toContain("?term=");
    });
  });
}

test("a remembered English choice carries a Spanish Term page over to the English one", async ({ page }) => {
  await page.goto(`${BASE}/`);
  await page.getByRole("link", { name: "English" }).click();

  await page.goto(`${BASE}/terms/attention/`);

  await expect(page).toHaveURL(`${BASE}/en/terms/attention/`);
});
