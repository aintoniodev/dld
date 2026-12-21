import { expect, test, type Page } from "@playwright/test";
import { BASE } from "./helpers.ts";

const COLOR_BG = "rgb(69, 0, 179)";
const WHITE = "rgb(255, 255, 255)";
const LIGHT_BG = "rgb(234, 234, 232)";
const DARK_BG = "rgb(7, 7, 7)";

const LANGUAGES = [
  { code: "es", path: "", settings: "Ajustes", theme: "Tema", system: "Sistema", colour: "Color", light: "Claro", dark: "Oscuro", sections: "Colorear por sección", mute: "Silenciar", about: "Acerca de", nav: "Principal", dictionary: "Diccionario", papers: "Artículos" },
  { code: "en", path: "/en", settings: "Settings", theme: "Theme", system: "System", colour: "Colour", light: "Light", dark: "Dark", sections: "Colour by Section", mute: "Mute", about: "About", nav: "Main", dictionary: "Dictionary", papers: "Papers" },
] as const;

const background = (page: Page) => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
const dataTheme = (page: Page) => page.evaluate(() => document.documentElement.getAttribute("data-theme"));

for (const lang of LANGUAGES) {
  test.describe(`${lang.code}: theme`, () => {
    const openMenu = async (page: Page) => {
      await page.getByRole("button", { name: lang.settings, exact: true }).click();
      return page.getByRole("group", { name: lang.settings, exact: true });
    };

    test("is Colour, white on deep purple, by default, whatever the system's colour scheme", async ({ page }) => {
      for (const scheme of ["light", "dark"] as const) {
        await page.emulateMedia({ colorScheme: scheme });
        await page.goto(`${BASE}${lang.path}/`);
        expect(await background(page), scheme).toBe(COLOR_BG);
        expect(await page.evaluate(() => getComputedStyle(document.body).color), scheme).toBe(WHITE);
        expect(await dataTheme(page), scheme).toBe("color");
      }
    });

    test("the settings menu offers Colour, Light and Dark, and the choice survives a reload", async ({ page }) => {
      await page.goto(`${BASE}${lang.path}/`);
      const menu = await openMenu(page);
      const choices = menu.getByRole("group", { name: lang.theme, exact: true });
      await expect(choices.getByRole("radio")).toHaveCount(3);
      await expect(choices.getByRole("radio", { name: lang.system })).toHaveCount(0);
      await expect(choices.getByRole("radio", { name: lang.colour })).toBeChecked();

      await choices.getByRole("radio", { name: lang.dark }).check();
      expect(await background(page)).toBe(DARK_BG);
      expect(await dataTheme(page)).toBe("dark");

      await page.reload();
      expect(await background(page)).toBe(DARK_BG);
      await expect((await openMenu(page)).getByRole("radio", { name: lang.dark })).toBeChecked();

      // An explicit choice beats the system's colour scheme, and Colour can be picked again.
      await page.emulateMedia({ colorScheme: "dark" });
      await page.getByRole("radio", { name: lang.light }).check();
      expect(await background(page)).toBe(LIGHT_BG);
      await page.getByRole("radio", { name: lang.colour }).check();
      expect(await background(page)).toBe(COLOR_BG);
      expect(await dataTheme(page)).toBe("color");
    });

    test("a stored 'system' choice from before becomes Colour", async ({ page }) => {
      await page.addInitScript(() => localStorage.setItem("dld-theme", "system"));
      await page.emulateMedia({ colorScheme: "dark" });
      await page.goto(`${BASE}${lang.path}/`);
      expect(await dataTheme(page)).toBe("color");
      expect(await background(page)).toBe(COLOR_BG);
      await expect((await openMenu(page)).getByRole("radio", { name: lang.colour })).toBeChecked();
    });

    test("the theme is applied before the page's own scripts run, so no other theme flashes first", async ({ page }) => {
      // Hold back every bundled script: the theme must already be in place without them.
      await page.route(/\/_astro\/.*\.js$/, (route) => route.abort());

      // Nothing stored: Colour, not the system's light.
      await page.emulateMedia({ colorScheme: "light" });
      await page.goto(`${BASE}${lang.path}/`);
      expect(await dataTheme(page)).toBe("color");
      expect(await background(page)).toBe(COLOR_BG);

      // A stored choice, and the retired "system".
      for (const [stored, theme, expected] of [["dark", "dark", DARK_BG], ["light", "light", LIGHT_BG], ["system", "color", COLOR_BG]] as const) {
        await page.addInitScript((value) => localStorage.setItem("dld-theme", value), stored);
        await page.goto(`${BASE}${lang.path}/`);
        expect(await dataTheme(page), stored).toBe(theme);
        expect(await background(page), stored).toBe(expected);
      }
    });

    test("applies on the Papers pages too", async ({ page }) => {
      await page.emulateMedia({ colorScheme: "light" });
      await page.addInitScript(() => localStorage.setItem("dld-theme", "dark"));

      await page.goto(`${BASE}${lang.path}/papers/`);
      expect(await background(page)).toBe(DARK_BG);
      await page.goto(`${BASE}${lang.path}/papers/attention-is-all-you-need/`);
      expect(await background(page)).toBe(DARK_BG);
    });

    test("the Papers feed fills the screen with flat purple in Colour, and keeps its Section tint in light and dark", async ({ page }) => {
      const feedBackground = () => page.locator(".paper-item").first().evaluate((el) => getComputedStyle(el).backgroundColor);

      await page.goto(`${BASE}${lang.path}/papers/`);
      // The feed's fill is a `color-mix()`, which Chrome serialises as `color(srgb …)`: the same purple as the page.
      expect(contrast(await feedBackground(), COLOR_BG)).toBeCloseTo(1, 2);

      await page.addInitScript(() => localStorage.setItem("dld-theme", "light"));
      await page.goto(`${BASE}${lang.path}/papers/`);
      expect(await feedBackground()).not.toBe(LIGHT_BG);
    });

    test("opens from the keyboard and holds theme, Section colours, sound and About", async ({ page }) => {
      await page.goto(`${BASE}${lang.path}/?term=attention`);
      const trigger = page.getByRole("button", { name: lang.settings, exact: true });
      await expect(trigger).toHaveAttribute("aria-expanded", "false");

      await trigger.focus();
      await page.keyboard.press("Enter");

      await expect(trigger).toHaveAttribute("aria-expanded", "true");
      const menu = page.getByRole("group", { name: lang.settings, exact: true });
      await expect(menu.getByRole("group", { name: lang.theme, exact: true }).getByRole("radio")).toHaveCount(3);
      await expect(menu.getByRole("button", { name: lang.sections })).toBeVisible();
      await expect(menu.getByRole("button", { name: lang.mute })).toBeVisible();
      await expect(menu.getByRole("button", { name: lang.about })).toBeVisible();
      // Focus moved into the menu, so it is usable without a mouse.
      expect(await page.evaluate(() => document.activeElement?.closest("[role=group]")?.getAttribute("aria-label") ?? "")).not.toBe("");

      await page.keyboard.press("Escape");

      await expect(trigger).toHaveAttribute("aria-expanded", "false");
      await expect(trigger).toBeFocused();
      // Escape closed the menu only; the open Term stays.
      await expect(page.getByRole("complementary").getByRole("heading", { level: 2, name: "Attention" })).toBeVisible();
    });
  });

  // The one settings menu is in every page's header, not only over the graph.
  test.describe(`${lang.code}: settings menu on the other pages`, () => {
    const AROUND = [
      ["a Term page", "terms/attention/"],
      ["the Papers feed", "papers/"],
      ["a Paper page", "papers/attention-is-all-you-need/"],
    ] as const;

    for (const [name, path] of AROUND) {
      test(`switches the theme on ${name}, and the choice survives a reload`, async ({ page }) => {
        await page.goto(`${BASE}${lang.path}/${path}`);
        expect(await background(page)).toBe(COLOR_BG);

        await page.getByRole("button", { name: lang.settings, exact: true }).click();
        await page.getByRole("group", { name: lang.settings, exact: true }).getByRole("radio", { name: lang.dark }).check();
        expect(await background(page)).toBe(DARK_BG);

        await page.reload();
        expect(await background(page)).toBe(DARK_BG);
        await page.getByRole("button", { name: lang.settings, exact: true }).click();
        await expect(page.getByRole("radio", { name: lang.dark })).toBeChecked();
      });

      test(`opens About on ${name}, and Esc closes it, giving the focus back`, async ({ page }) => {
        await page.goto(`${BASE}${lang.path}/${path}`);
        const trigger = page.getByRole("button", { name: lang.settings, exact: true });
        await expect(page.getByRole("dialog")).toHaveCount(0);

        await trigger.click();
        await page.getByRole("group", { name: lang.settings, exact: true }).getByRole("button", { name: lang.about, exact: true }).click();

        const dialog = page.getByRole("dialog", { name: lang.about });
        await expect(dialog).toBeVisible();
        await expect(dialog.getByRole("link", { name: "The AI Coding Dictionary" })).toHaveAttribute("href", "https://aicodingdictionary.com");

        await page.keyboard.press("Escape");
        await expect(dialog).toHaveCount(0);
        await expect(trigger).toBeFocused();
      });

      test(`offers sound and theme but not Section colours on ${name}`, async ({ page }) => {
        await page.goto(`${BASE}${lang.path}/${path}`);
        await page.getByRole("button", { name: lang.settings, exact: true }).click();

        const menu = page.getByRole("group", { name: lang.settings, exact: true });
        await expect(menu.getByRole("group", { name: lang.theme, exact: true }).getByRole("radio")).toHaveCount(3);
        await expect(menu.getByRole("button", { name: lang.mute, exact: true })).toBeVisible();
        await expect(menu.getByRole("button", { name: lang.about, exact: true })).toBeVisible();
        await expect(menu.getByRole("button", { name: lang.sections, exact: true })).toHaveCount(0);
      });
    }

    test("the sound choice made on one page holds on the next", async ({ page }) => {
      await page.goto(`${BASE}${lang.path}/terms/attention/`);
      await page.getByRole("button", { name: lang.settings, exact: true }).click();
      const mute = page.getByRole("group", { name: lang.settings, exact: true }).getByRole("button", { name: lang.mute, exact: true });
      await expect(mute).toHaveAttribute("aria-pressed", "false");
      await mute.click();
      await expect(mute).toHaveAttribute("aria-pressed", "true");

      await page.goto(`${BASE}${lang.path}/papers/`);
      await page.getByRole("button", { name: lang.settings, exact: true }).click();
      await expect(page.getByRole("group", { name: lang.settings, exact: true }).getByRole("button", { name: lang.mute, exact: true })).toHaveAttribute("aria-pressed", "true");
    });
  });

  test.describe(`${lang.code}: header`, () => {
    for (const [name, path] of [["dictionary", ""], ["Papers list", "papers/"], ["a Paper", "papers/attention-is-all-you-need/"]] as const) {
      test(`shows the mark, ${lang.dictionary}, ${lang.papers} and the language toggle on the ${name} page`, async ({ page }) => {
        await page.goto(`${BASE}${lang.path}/${path}`);

        const header = page.getByRole("banner");
        await expect(header.getByRole("link", { name: "aintonio.dev" })).toHaveAttribute("href", "https://aintonio.dev/");
        const nav = header.getByRole("navigation", { name: lang.nav });
        await expect(nav.getByRole("link", { name: lang.dictionary, exact: true })).toHaveAttribute("href", `${BASE}${lang.path}/`);
        await expect(nav.getByRole("link", { name: lang.papers, exact: true })).toHaveAttribute("href", `${BASE}${lang.path}/papers/`);
        await expect(header.getByRole("link", { name: "Español" })).toHaveText("ES");
        await expect(header.getByRole("link", { name: "English" })).toHaveText("EN");
      });
    }
  });
}

test.describe("fonts", () => {
  test("the four fonts are self-hosted: they load under the CSP with no request leaving the site", async ({ page }) => {
    const origins = new Set<string>();
    const fonts: string[] = [];
    const violations: string[] = [];
    page.on("request", (request) => origins.add(new URL(request.url()).origin));
    page.on("response", (response) => response.url().endsWith(".woff2") && fonts.push(new URL(response.url()).pathname));
    page.on("console", (message) => /Content Security Policy/i.test(message.text()) && violations.push(message.text()));

    await page.goto(`${BASE}/`, { waitUntil: "networkidle" });

    const loaded = await page.evaluate(async () => {
      await document.fonts.ready;
      return [...document.fonts].filter((face) => face.status === "loaded").map((face) => `${face.family.replace(/["']/g, "")} ${face.style}`);
    });
    expect(loaded).toEqual(expect.arrayContaining(["Instrument Sans Variable normal", "Bricolage Grotesque Variable normal", "JetBrains Mono Variable normal", "Fraunces Variable italic"]));
    expect(fonts.every((path) => path.startsWith(`${BASE}/_astro/`))).toBe(true);
    expect(origins).toEqual(new Set([new URL(page.url()).origin]));
    expect(violations).toEqual([]);
  });

  test("text, headings and labels use their own fonts", async ({ page }) => {
    await page.goto(`${BASE}/`);

    const family = (selector: string) => page.locator(selector).first().evaluate((el) => getComputedStyle(el).fontFamily);
    expect(await family("body")).toContain("Instrument Sans Variable");
    expect(await family("h1")).toContain("Bricolage Grotesque Variable");
    expect(await family("h1 em")).toContain("Fraunces Variable");
    expect(await family(".text-list-label")).toContain("JetBrains Mono Variable");
  });
});

/** WCAG contrast of two CSS colours as Chrome serialises them (`rgb(...)`, `rgba(...)`, or `color(srgb ...)`). */
function contrast(a: string, b: string): number {
  const channels = (css: string): number[] => {
    const numbers = css.match(/-?\d*\.?\d+/g)!.map(Number);
    return css.startsWith("color(") ? numbers.slice(0, 3).map((n) => n * 255) : numbers.slice(0, 3);
  };
  const luminance = (css: string) => {
    const [r, g, bl] = channels(css).map((c) => {
      const s = c / 255;
      return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    }) as [number, number, number];
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [hi, lo] = [Math.max(luminance(a), luminance(b)), Math.min(luminance(a), luminance(b))];
  return (hi + 0.05) / (lo + 0.05);
}

/** The text colour of the first match, and the first opaque background behind it. */
const inkOn = (page: Page, selector: string) =>
  page.locator(selector).first().evaluate((el) => {
    let ground: Element | null = el;
    let background = "rgba(0, 0, 0, 0)";
    while (ground) {
      background = getComputedStyle(ground).backgroundColor;
      // A see-through fill (the 9% wash behind "Avoid", say) lets the page's own background decide.
      const alpha = background.match(/-?\d*\.?\d+/g)?.map(Number)[3];
      if (alpha === undefined || alpha >= 1) break;
      ground = ground.parentElement;
    }
    return { ink: getComputedStyle(el).color, background };
  });

async function expectReadable(page: Page, selector: string, minimum = 4.5) {
  const { ink, background } = await inkOn(page, selector);
  expect(contrast(ink, background), `${selector}: ${ink} on ${background}`).toBeGreaterThanOrEqual(minimum);
}

test.describe("the Colour theme reads on every surface", () => {
  test("header, search results, settings menu, About dialog, panel, formula and graph labels (desktop)", async ({ page }) => {
    await page.goto(`${BASE}/?term=attention`);
    await expect(page.getByRole("complementary").getByRole("heading", { level: 2, name: "Attention" })).toBeVisible();
    // The heading is there before the Term's JSON arrives; the blocks below it are the loaded state.
    await expect(page.locator(".panel .panel-blocks")).toBeVisible();
    expect(await background(page)).toBe(COLOR_BG);

    for (const selector of [".main-nav a", ".language-toggle a", ".main-nav a[aria-current]", ".graph-label", ".panel h2", ".panel h3", ".panel-meta", ".panel-formula", ".panel-chips a", ".panel-avoid h3"]) {
      await expectReadable(page, selector);
    }
    // The focus ring and the rules reach 3:1 (the ring is drawn in --accent).
    expect(await page.evaluate(() => getComputedStyle(document.querySelector(".panel")!).borderLeftColor)).not.toBe("rgba(0, 0, 0, 0)");

    await page.getByRole("searchbox").fill("attention");
    await page.locator(".search-results button").first().waitFor();
    await expectReadable(page, ".search-results button");
    await expectReadable(page, ".search-results");

    await page.getByRole("button", { name: "Ajustes", exact: true }).click();
    for (const selector of [".settings-menu", ".settings-theme legend", ".settings-theme input:checked + span", ".settings-theme input:not(:checked) + span", ".settings-menu button[data-setting=mute]"]) {
      await expectReadable(page, selector);
    }
    await page.getByRole("group", { name: "Ajustes", exact: true }).getByRole("button", { name: "Acerca de", exact: true }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await expectReadable(page, ".about");
    await expectReadable(page, ".about a");
  });

  test("the mobile sheet, Term pages, the Papers feed and the 404 page", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${BASE}/?term=attention`);
    await expect(page.locator(".carousel")).toBeVisible();
    await expect(
      page.locator(".carousel > .panel").filter({ has: page.getByRole("heading", { level: 2, name: "Attention", exact: true }) }).locator(".panel-blocks"),
    ).toBeVisible();
    for (const selector of [".carousel > .panel h2", ".carousel > .panel h3", ".carousel .panel-formula", ".carousel .panel-chips a"]) await expectReadable(page, selector);

    for (const path of ["terms/attention/", "papers/", "papers/attention-is-all-you-need/"]) {
      await page.goto(`${BASE}/${path}`);
      expect(await background(page), path).toBe(COLOR_BG);
      for (const selector of ["h1", "main a", "main p, main .paper-item-authors"]) await expectReadable(page, selector);
    }
    await page.goto(`${BASE}/terms/attention/`);
    await expectReadable(page, ".term-page-formula");

    await page.goto(`${BASE}/nope/`);
    expect(await background(page)).toBe(COLOR_BG);
    await expectReadable(page, "h1");
    await expectReadable(page, "main a");
  });

  test("links stay distinguishable: underlined, in a tint of the ink", async ({ page }) => {
    await page.goto(`${BASE}/terms/attention/`);
    const link = await page.locator(".term-page-definition a").first().evaluate((el) => ({ line: getComputedStyle(el).textDecorationLine, colour: getComputedStyle(el).color, ink: getComputedStyle(el.parentElement!).color }));
    expect(link.line).toContain("underline");
    expect(link.colour).not.toBe(link.ink);
  });

  for (const colours of [false, true]) {
    test(`Section colours ${colours ? "on" : "off"}: the legend, the panel and the toggle stay legible on purple`, async ({ page }) => {
      await page.addInitScript((on) => localStorage.setItem("dld-colour-by-section", on), colours ? "1" : "0");
      await page.goto(`${BASE}/?term=attention`);
      await expect(page.getByRole("complementary").getByRole("heading", { level: 2, name: "Attention" })).toBeVisible();
      await expectReadable(page, ".panel h2");
      await expectReadable(page, ".panel-formula");
      await page.getByRole("button", { name: "Ajustes", exact: true }).click();
      const toggle = page.getByRole("button", { name: "Colorear por sección" });
      await expect(toggle).toHaveAttribute("aria-pressed", colours ? "true" : "false");
      await expectReadable(page, ".settings-menu button[data-setting=colour]");
      if (colours) {
        // Every swatch of the legend stands out from the purple page (3:1).
        const swatches = await page.locator(".legend-swatch").evaluateAll((els) => els.map((el) => getComputedStyle(el).backgroundColor));
        expect(swatches.length).toBeGreaterThan(0);
        for (const swatch of swatches) expect(contrast(swatch, COLOR_BG), swatch).toBeGreaterThanOrEqual(3);
      }
    });
  }
});
