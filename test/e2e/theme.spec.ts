import { expect, test, type Page } from "@playwright/test";
import { BASE } from "./helpers.ts";

const LIGHT_BG = "rgb(234, 234, 232)";
const DARK_BG = "rgb(7, 7, 7)";

const LANGUAGES = [
  { code: "es", path: "", settings: "Ajustes", theme: "Tema", system: "Sistema", light: "Claro", dark: "Oscuro", colour: "Colorear por sección", mute: "Silenciar", about: "Acerca de", nav: "Principal", dictionary: "Diccionario", papers: "Artículos" },
  { code: "en", path: "/en", settings: "Settings", theme: "Theme", system: "System", light: "Light", dark: "Dark", colour: "Colour by Section", mute: "Mute", about: "About", nav: "Main", dictionary: "Dictionary", papers: "Papers" },
] as const;

const background = (page: Page) => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
const dataTheme = (page: Page) => page.evaluate(() => document.documentElement.getAttribute("data-theme"));

for (const lang of LANGUAGES) {
  test.describe(`${lang.code}: theme`, () => {
    const openMenu = async (page: Page) => {
      await page.getByRole("button", { name: lang.settings, exact: true }).click();
      return page.getByRole("group", { name: lang.settings, exact: true });
    };

    test("follows the system's colour scheme by default", async ({ page }) => {
      await page.emulateMedia({ colorScheme: "light" });
      await page.goto(`${BASE}${lang.path}/`);
      expect(await background(page)).toBe(LIGHT_BG);
      expect(await dataTheme(page)).toBeNull();

      await page.emulateMedia({ colorScheme: "dark" });
      expect(await background(page)).toBe(DARK_BG);
    });

    test("the settings menu switches between system, light and dark, and the choice survives a reload", async ({ page }) => {
      await page.emulateMedia({ colorScheme: "light" });
      await page.goto(`${BASE}${lang.path}/`);
      const menu = await openMenu(page);
      const choices = menu.getByRole("group", { name: lang.theme, exact: true });
      await expect(choices.getByRole("radio", { name: lang.system })).toBeChecked();

      await choices.getByRole("radio", { name: lang.dark }).check();
      expect(await background(page)).toBe(DARK_BG);
      expect(await dataTheme(page)).toBe("dark");

      await page.reload();
      expect(await background(page)).toBe(DARK_BG);
      await expect((await openMenu(page)).getByRole("radio", { name: lang.dark })).toBeChecked();

      // An explicit choice beats the system; going back to "system" follows it again.
      await page.getByRole("radio", { name: lang.light }).check();
      await page.emulateMedia({ colorScheme: "dark" });
      expect(await background(page)).toBe(LIGHT_BG);
      await page.getByRole("radio", { name: lang.system }).check();
      expect(await background(page)).toBe(DARK_BG);
      expect(await dataTheme(page)).toBeNull();
    });

    test("the stored theme is applied before the page's own scripts run, so there is no flash", async ({ page }) => {
      await page.emulateMedia({ colorScheme: "light" });
      await page.addInitScript(() => localStorage.setItem("dld-theme", "dark"));
      // Hold back every bundled script: the dark theme must already be in place without them.
      await page.route(/\/_astro\/.*\.js$/, (route) => route.abort());

      await page.goto(`${BASE}${lang.path}/`);

      expect(await dataTheme(page)).toBe("dark");
      expect(await background(page)).toBe(DARK_BG);
    });

    test("applies on the Papers pages too", async ({ page }) => {
      await page.emulateMedia({ colorScheme: "light" });
      await page.addInitScript(() => localStorage.setItem("dld-theme", "dark"));

      await page.goto(`${BASE}${lang.path}/papers/`);
      expect(await background(page)).toBe(DARK_BG);
      await page.goto(`${BASE}${lang.path}/papers/attention-is-all-you-need/`);
      expect(await background(page)).toBe(DARK_BG);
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
      await expect(menu.getByRole("button", { name: lang.colour })).toBeVisible();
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
        await page.emulateMedia({ colorScheme: "light" });
        await page.goto(`${BASE}${lang.path}/${path}`);
        expect(await background(page)).toBe(LIGHT_BG);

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
        await expect(menu.getByRole("button", { name: lang.colour, exact: true })).toHaveCount(0);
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
