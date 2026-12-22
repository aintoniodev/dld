import { expect, test, type Page } from "@playwright/test";
import { clickNode, panel, picture as graphPicture } from "./graph-helpers.ts";
import { BASE } from "./helpers.ts";

// Section colours, sounds, share, copy as Markdown and the About panel, in both languages, against the built site.
test.use({ reducedMotion: "reduce", permissions: ["clipboard-read", "clipboard-write"] });

const LANGUAGES = [
  {
    code: "es",
    path: "",
    settings: "Ajustes",
    colour: "Colorear por sección",
    mute: "Silenciar",
    about: "Acerca de",
    share: "Compartir",
    copy: "Copiar como Markdown",
    linkCopied: "Enlace copiado",
    markdownCopied: "Markdown copiado",
    legend: "Leyenda de secciones",
    attentionSection: "Attention & Transformers",
    dropoutSection: "Regularization",
    intuition: "## Intuición",
    close: "Cerrar",
    inspiration: /El diseño está copiado, con crédito, de The AI Coding Dictionary, de Matt Pocock \/ AI Hero\. Los textos son del propio autor\./,
  },
  {
    code: "en",
    path: "/en",
    settings: "Settings",
    colour: "Colour by Section",
    mute: "Mute",
    about: "About",
    share: "Share",
    copy: "Copy as Markdown",
    linkCopied: "Link copied",
    markdownCopied: "Markdown copied",
    legend: "Section legend",
    attentionSection: "Attention & Transformers",
    dropoutSection: "Regularization",
    intuition: "## Intuition",
    close: "Close",
    inspiration: /The design is a credited copy of The AI Coding Dictionary, by Matt Pocock \/ AI Hero\. The texts are the author's own\./,
  },
] as const;

// The legend and settings sit over the graph; keep them out of the comparison so only the nodes count.
const picture = (page: Page) => graphPicture(page, { maskTools: true });
const clipboard = (page: Page) => page.evaluate(() => navigator.clipboard.readText());

/** The settings menu's button, after making sure the menu is open (it closes on Esc, outside clicks and About). */
async function setting(page: Page, lang: { settings: string }, name: string) {
  const trigger = page.getByRole("button", { name: lang.settings, exact: true });
  if ((await trigger.getAttribute("aria-expanded")) !== "true") await trigger.click();
  return page.getByRole("group", { name: lang.settings, exact: true }).getByRole("button", { name, exact: true });
}

/** Closes the settings menu, which would otherwise sit over the panel's close button. */
async function closeSettings(page: Page, lang: { settings: string }) {
  const trigger = page.getByRole("button", { name: lang.settings, exact: true });
  if ((await trigger.getAttribute("aria-expanded")) === "true") await trigger.click();
}

/** Counts every oscillator the page starts, so a test can tell whether a sound played. */
async function listenForSounds(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { __tones: number };
    w.__tones = 0;
    const original = AudioContext.prototype.createOscillator;
    AudioContext.prototype.createOscillator = function (this: AudioContext) {
      w.__tones++;
      return original.call(this);
    };
  });
}
const tones = (page: Page) => page.evaluate(() => (window as unknown as { __tones: number }).__tones);

/** Fails the test if the browser blocked anything for the CSP while the page ran. */
function watchCsp(page: Page): () => string[] {
  const violations: string[] = [];
  page.on("console", (message) => {
    if (/Content Security Policy/i.test(message.text())) violations.push(message.text());
  });
  return () => violations;
}

for (const lang of LANGUAGES) {
  test.describe(`${lang.code}: Section colours`, () => {
    test("the toggle recolours nodes by Section and shows a legend", async ({ page }) => {
      await page.goto(`${BASE}${lang.path}/`);
      const toggle = await setting(page, lang, lang.colour);
      await expect(toggle).toHaveAttribute("aria-pressed", "false");
      await expect(page.getByRole("list", { name: lang.legend })).toHaveCount(0);
      const plain = await picture(page);

      await toggle.click();

      await expect(toggle).toHaveAttribute("aria-pressed", "true");
      await expect.poll(async () => (await picture(page)).equals(plain)).toBe(false);
      const legend = page.getByRole("list", { name: lang.legend });
      await expect(legend).toBeVisible();
      await expect(legend.getByText(lang.attentionSection)).toBeVisible();
      await expect(legend.getByText(lang.dropoutSection)).toBeVisible();

      await toggle.click();
      await expect(toggle).toHaveAttribute("aria-pressed", "false");
      await expect.poll(async () => (await picture(page)).equals(plain)).toBe(true);
      await expect(legend).toHaveCount(0);
    });

    test("the colour choice survives a reload", async ({ page }) => {
      await page.goto(`${BASE}${lang.path}/`);
      await (await setting(page, lang, lang.colour)).click();

      await page.reload();

      await expect(await setting(page, lang, lang.colour)).toHaveAttribute("aria-pressed", "true");
      await expect(page.getByRole("list", { name: lang.legend })).toBeVisible();
    });
  });

  test.describe(`${lang.code}: sounds`, () => {
    test("play on key interactions, and mute silences them, and mute is remembered", async ({ page }) => {
      await listenForSounds(page);
      await page.goto(`${BASE}${lang.path}/`);
      await expect(await setting(page, lang, lang.mute)).toHaveAttribute("aria-pressed", "false");
      expect(await tones(page)).toBe(0); // nothing plays on load

      await clickNode(page, "attention");
      await expect(panel(page)).toBeVisible();
      expect(await tones(page)).toBeGreaterThan(0);

      await (await setting(page, lang, lang.mute)).click();
      await expect(await setting(page, lang, lang.mute)).toHaveAttribute("aria-pressed", "true");
      const heard = await tones(page);
      await closeSettings(page, lang);
      await clickNode(page, "softmax");
      await expect(panel(page).getByRole("heading", { level: 2, name: "Softmax" })).toBeVisible();
      await (await setting(page, lang, lang.colour)).click();
      expect(await tones(page)).toBe(heard);

      await page.reload();
      await expect(await setting(page, lang, lang.mute)).toHaveAttribute("aria-pressed", "true");
      const afterReload = await tones(page);
      await closeSettings(page, lang);
      await clickNode(page, "diffusion-model");
      await expect(panel(page)).toBeVisible();
      expect(await tones(page)).toBe(afterReload);

      await (await setting(page, lang, lang.mute)).click();
      await closeSettings(page, lang);
      await clickNode(page, "attention");
      await expect(panel(page).getByRole("heading", { level: 2, name: "Attention" })).toBeVisible();
      expect(await tones(page)).toBeGreaterThan(afterReload);
    });

    test("blocked storage doesn't break the page", async ({ page }) => {
      await page.addInitScript(() => {
        Object.defineProperty(window, "localStorage", {
          get() {
            throw new DOMException("blocked", "SecurityError");
          },
        });
      });
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(error.message));

      await page.goto(`${BASE}${lang.path}/`);
      await (await setting(page, lang, lang.colour)).click();
      await (await setting(page, lang, lang.mute)).click();
      await expect(await setting(page, lang, lang.colour)).toHaveAttribute("aria-pressed", "true");
      await expect(await setting(page, lang, lang.mute)).toHaveAttribute("aria-pressed", "true");
      await clickNode(page, "attention");
      await expect(panel(page).getByRole("heading", { level: 2, name: "Attention" })).toBeVisible();
      expect(errors).toEqual([]);
    });
  });

  test.describe(`${lang.code}: share and copy as Markdown`, () => {
    test("share copies the Term page's address when there is no share sheet", async ({ page }) => {
      const violations = watchCsp(page);
      await page.goto(`${BASE}${lang.path}/?term=attention`);

      await panel(page).getByRole("button", { name: lang.share }).click();

      await expect(panel(page).getByRole("status")).toHaveText(lang.linkCopied);
      expect(await clipboard(page)).toBe(`${new URL(page.url()).origin}${BASE}${lang.path}/terms/attention/`);
      expect(violations()).toEqual([]);
    });

    test("share hands the Term page's address to the native share sheet when the browser has one", async ({ page }) => {
      await page.addInitScript(() => {
        (navigator as unknown as { share: (data: unknown) => Promise<void> }).share = async (data) => {
          (window as unknown as { __shared: unknown }).__shared = data;
        };
      });
      await page.goto(`${BASE}${lang.path}/?q=ignored&term=attention`);

      await panel(page).getByRole("button", { name: lang.share }).click();

      await expect.poll(() => page.evaluate(() => (window as unknown as { __shared?: unknown }).__shared)).toEqual({
        title: "Attention",
        url: `${new URL(page.url()).origin}${BASE}${lang.path}/terms/attention/`,
      });
    });

    test("copy as Markdown puts the whole Term on the clipboard in the active language", async ({ page }) => {
      const violations = watchCsp(page);
      await page.goto(`${BASE}${lang.path}/?term=attention`);
      const origin = new URL(page.url()).origin;

      await panel(page).getByRole("button", { name: lang.copy }).click();

      await expect(panel(page).getByRole("status")).toHaveText(lang.markdownCopied);
      const markdown = await clipboard(page);
      expect(markdown.startsWith("# Attention\n")).toBe(true);
      expect(markdown).toContain(`*${lang.attentionSection}*`);
      expect(markdown).toContain(lang.intuition);
      expect(markdown).toContain("$$\n\\mathrm{Attention}(Q, K, V)");
      expect(markdown).toContain("[Attention Is All You Need](https://arxiv.org/abs/1706.03762) (2017)");
      expect(markdown).toContain(`](${origin}${BASE}${lang.path}/terms/softmax/)`);
      expect(markdown).not.toContain("[[");
      expect(markdown).not.toMatch(/<\/?(p|a|span)\b/); // Markdown, not rendered HTML
      expect(violations()).toEqual([]);
    });

    test("the copy is in the language that is active", async ({ page }) => {
      await page.goto(`${BASE}${lang.path}/?term=attention`);
      await panel(page).getByRole("button", { name: lang.copy }).click();
      await expect(panel(page).getByRole("status")).toHaveText(lang.markdownCopied);

      expect(await clipboard(page)).toContain(lang.code === "es" ? "Permite que cada posición" : "Lets each position");
    });
  });

  test.describe(`${lang.code}: About panel`, () => {
    test("opens, credits the AI Coding Dictionary, and closes with the button, Escape and the backdrop", async ({ page }) => {
      const violations = watchCsp(page);
      await page.goto(`${BASE}${lang.path}/?term=attention`);
      const openButton = page.getByRole("button", { name: lang.settings, exact: true });
      await expect(page.getByRole("dialog")).toHaveCount(0);

      await (await setting(page, lang, lang.about)).click();

      const dialog = page.getByRole("dialog", { name: lang.about });
      await expect(dialog).toBeVisible();
      await expect(dialog).toContainText(lang.inspiration);
      await expect(dialog).toContainText(lang.code === "es" ? "Los textos son del propio autor" : "The texts are the author's own");
      await expect(dialog.getByRole("link", { name: "The AI Coding Dictionary" })).toHaveAttribute("href", "https://aicodingdictionary.com");

      await dialog.getByRole("button", { name: lang.close }).click();
      await expect(dialog).toHaveCount(0);
      await expect(openButton).toBeFocused();

      await (await setting(page, lang, lang.about)).click();
      await expect(dialog).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(dialog).toHaveCount(0);
      // Escape closed the About panel only; the open Term stays.
      await expect(panel(page).getByRole("heading", { level: 2, name: "Attention" })).toBeVisible();
      await expect(page).toHaveURL(`${BASE}${lang.path}/?term=attention`);

      await (await setting(page, lang, lang.about)).click();
      await page.mouse.click(5, 5);
      await expect(dialog).toHaveCount(0);
      expect(violations()).toEqual([]);
    });
  });
}

test.describe("phone width", () => {
  test.use({ viewport: { width: 375, height: 667 } });

  test("the controls, legend and About fit the screen", async ({ page }) => {
    await page.goto(`${BASE}/`);
    await (await setting(page, { settings: "Ajustes" }, "Colorear por sección")).click();

    for (const control of ["Colorear por sección", "Silenciar", "Acerca de"]) {
      const box = await (await setting(page, { settings: "Ajustes" }, control)).boundingBox();
      expect(box!.x).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width).toBeLessThanOrEqual(375);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

    await (await setting(page, { settings: "Ajustes" }, "Acerca de")).click();
    const box = await page.getByRole("dialog").boundingBox();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(375);

    await page.getByRole("dialog").getByRole("button", { name: "Cerrar" }).click();
    await clickNode(page, "attention");
    await expect(panel(page).getByRole("button", { name: "Compartir" })).toBeVisible();
    await expect(panel(page).getByRole("button", { name: "Copiar como Markdown" })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });
});
