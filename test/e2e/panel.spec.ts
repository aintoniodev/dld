import { expect, test, type Locator, type Page } from "@playwright/test";
import { canvas, listedHeadings, listedSlugs, panel } from "./graph-helpers.ts";
import { BASE } from "./helpers.ts";

// The slide-over panel as a reader sees it: where it sits, what it shows and in which order, the chat bubbles,
// the pager, the ← → hint, and motion. The graph is only ever driven through the page (deep links), never the canvas.

const LANGS = [
  {
    code: "es",
    path: "",
    section: "Attention & Transformers",
    headings: ["Intuición", "Se oye por ahí", "Ojo con", "Conecta con", "Artículos"],
    next: "Término siguiente",
    previous: "Término anterior",
    full: "Leer entrada completa",
    share: "Compartir",
    hint: "Usa ← → para ir de un término a otro",
    question: "Todas las heads le meten casi toda la attention",
    answer: "Seguramente no.",
  },
  {
    code: "en",
    path: "/en",
    section: "Attention & Transformers",
    headings: ["Intuition", "Heard in the wild", "Avoid", "Connects to", "Papers"],
    next: "Next Term",
    previous: "Previous Term",
    full: "Read full entry",
    share: "Share",
    hint: "Use ← → to move between Terms",
    question: "Every head puts most of its attention",
    answer: "Probably not.",
  },
];

/** Whether `a` comes before `b` on the page, reading top to bottom. */
async function above(a: Locator, b: Locator): Promise<boolean> {
  const [first, second] = [await a.boundingBox(), await b.boundingBox()];
  return first!.y < second!.y;
}

/** Opens `slug` by its deep link and waits for the panel. */
async function openedTerm(page: Page, path: string, slug: string) {
  await page.goto(`${BASE}${path}/?term=${slug}`);
  await expect(panel(page).getByRole("heading", { level: 2 })).toBeVisible();
  return panel(page);
}

for (const lang of LANGS) {
  test.describe(`${lang.code}: slide-over panel`, () => {
    test("sits over the graph on the right, a third of the width and the full height, leaving the graph behind it", async ({ page }) => {
      await page.goto(`${BASE}${lang.path}/`);
      const widthBefore = (await canvas(page).boundingBox())!.width;

      await page.goto(`${BASE}${lang.path}/?term=attention`);
      const entry = panel(page);
      await expect(entry).toBeVisible();

      const viewport = page.viewportSize()!;
      const box = (await entry.boundingBox())!;
      const graphBox = (await canvas(page).boundingBox())!;
      expect(box.width / viewport.width).toBeGreaterThan(0.28);
      expect(box.width / viewport.width).toBeLessThan(0.4);
      expect(box.x + box.width).toBeCloseTo(viewport.width, -1);
      // The panel is as tall as the graph it covers, and the graph keeps its full width underneath.
      expect(box.height).toBeGreaterThanOrEqual(graphBox.height - 2);
      expect(graphBox.width).toBeCloseTo(widthBefore, -1);
      expect(graphBox.width).toBeGreaterThan(viewport.width - 4);
    });

    test("opens as a region with the Term's heading, its Section and a zero-padded counter", async ({ page }) => {
      await page.goto(`${BASE}${lang.path}/`);
      const slugs = await listedSlugs(page);
      const entry = await openedTerm(page, lang.path, "attention");

      await expect(entry.getByRole("heading", { level: 2, name: "Attention" })).toBeVisible();
      await expect(entry.getByText(lang.section)).toBeVisible();
      const position = String(slugs.indexOf("attention") + 1).padStart(2, "0");
      await expect(entry.getByText(`${position} / ${slugs.length}`)).toBeVisible();

      await page.goto(`${BASE}${lang.path}/?term=${slugs[0]}`);
      await expect(panel(page).getByText(`01 / ${slugs.length}`)).toBeVisible();
    });

    test("shows its blocks in the copied order, from the meta row to the pager", async ({ page }) => {
      const entry = await openedTerm(page, lang.path, "attention");
      const section = entry.getByText(lang.section);
      const title = entry.getByRole("heading", { level: 2, name: "Attention" });
      const short = entry.getByText(/^(Permite que cada posición|Lets each position)/);
      const formula = entry.locator(".katex-html");
      const full = entry.getByText(/construye cada salida como una media ponderada|builds each output as a weighted average/);
      const [intuition, heard, avoid, connects, papers] = lang.headings.map((name) => entry.getByRole("heading", { name }));
      const read = entry.getByRole("link", { name: lang.full });
      const share = entry.getByRole("button", { name: lang.share });
      const next = entry.getByRole("button", { name: lang.next });

      const inOrder = [section, title, short, formula, full, intuition!, heard!, avoid!, connects!, papers!, read, share, next];
      for (let i = 1; i < inOrder.length; i++) {
        expect(await above(inOrder[i - 1]!, inOrder[i]!), `block ${i} should come after block ${i - 1}`).toBe(true);
      }
    });

    test("shows Heard in the wild as chat bubbles: the question on the left, the answer on the right, in reading order", async ({ page }) => {
      const entry = await openedTerm(page, lang.path, "attention");
      const question = entry.getByText(lang.question);
      const answer = entry.getByText(lang.answer);
      await question.scrollIntoViewIfNeeded();

      const [q, a] = [(await question.boundingBox())!, (await answer.boundingBox())!];
      expect(a.x).toBeGreaterThan(q.x);
      expect(a.x + a.width).toBeGreaterThan(q.x + q.width);
      expect(q.y).toBeLessThan(a.y);

      // A screen reader goes through the panel in document order: the question, then the answer.
      await expect(entry.getByRole("heading", { name: lang.headings[1]! }).locator("xpath=following-sibling::*[1]")).toContainText(lang.question);
      const order = await entry.evaluate(
        (root, [first, second]) => {
          const text = root.textContent ?? "";
          return text.indexOf(first!) < text.indexOf(second!);
        },
        [lang.question, lang.answer],
      );
      expect(order).toBe(true);
    });

    test("marks Avoid with its own tone and rolls the Connections pills", async ({ page }) => {
      const entry = await openedTerm(page, lang.path, "attention");
      const connects = entry.getByRole("navigation", { name: lang.headings[3]! });
      await expect(connects.getByRole("link", { name: "Softmax" })).toBeVisible();

      const avoidText = entry.getByRole("heading", { name: lang.headings[2]! }).locator("xpath=..");
      const [bar, plain] = await Promise.all([
        avoidText.evaluate((el) => getComputedStyle(el).borderLeftWidth),
        entry.getByRole("heading", { name: lang.headings[1]! }).locator("xpath=..").evaluate((el) => getComputedStyle(el).borderLeftWidth),
      ]);
      expect(bar).not.toBe(plain);
    });

    test("pages through the Terms in dictionary order and stops at the ends", async ({ page }) => {
      await page.goto(`${BASE}${lang.path}/`);
      const slugs = await listedSlugs(page);
      const names = await listedHeadings(page).allTextContents();

      const entry = await openedTerm(page, lang.path, slugs[0]!);
      await expect(entry.getByRole("button", { name: lang.previous })).toBeDisabled();
      // The next Term's name is on the pager button.
      await expect(entry.getByRole("button", { name: lang.next })).toContainText(names[1]!);

      await entry.getByRole("button", { name: lang.next }).click();
      await expect(entry.getByRole("heading", { level: 2 })).toHaveText(names[1]!);
      await expect(entry.getByRole("button", { name: lang.previous })).toContainText(names[0]!);
      await expect(page).toHaveURL(`${BASE}${lang.path}/?term=${slugs[1]}`);

      await page.goto(`${BASE}${lang.path}/?term=${slugs.at(-1)}`);
      await expect(panel(page).getByRole("button", { name: lang.next })).toBeDisabled();
      await page.keyboard.press("ArrowRight");
      await expect(panel(page).getByRole("heading", { level: 2 })).toHaveText(names.at(-1)!);
    });

    test("← and → move between Terms, and Esc closes the panel", async ({ page }) => {
      await page.goto(`${BASE}${lang.path}/`);
      const names = await listedHeadings(page).allTextContents();
      const slugs = await listedSlugs(page);
      const at = slugs.indexOf("attention");

      const entry = await openedTerm(page, lang.path, "attention");
      await page.keyboard.press("ArrowRight");
      await expect(entry.getByRole("heading", { level: 2 })).toHaveText(names[at + 1]!);
      await page.keyboard.press("ArrowLeft");
      await page.keyboard.press("ArrowLeft");
      await expect(entry.getByRole("heading", { level: 2 })).toHaveText(names[at - 1]!);

      await page.keyboard.press("Escape");
      await expect(panel(page)).toHaveCount(0);
    });

    test("tells a new reader once that ← → browse Terms, and not again after a reload", async ({ page }) => {
      const entry = await openedTerm(page, lang.path, "attention");
      await expect(entry.getByText(lang.hint)).toBeVisible();

      // Opening another Term in the same visit doesn't bring it back...
      await page.keyboard.press("ArrowRight");
      await expect(entry.getByText(lang.hint)).toHaveCount(0);
      await page.keyboard.press("Escape");
      await page.goto(`${BASE}${lang.path}/?term=attention`);
      // ...and neither does a reload.
      await expect(panel(page).getByRole("heading", { level: 2, name: "Attention" })).toBeVisible();
      await expect(panel(page).getByText(lang.hint)).toHaveCount(0);
    });
  });
}

test.describe("motion", () => {
  test.describe("with reduced motion", () => {
    test.use({ reducedMotion: "reduce" });

    test("the panel and its blocks appear without any animation", async ({ page }) => {
      const entry = await openedTerm(page, "", "attention");
      const { running, named } = await entry.evaluate((el) => ({
        running: el.getAnimations({ subtree: true }).length,
        named: [el, ...el.querySelectorAll("*")].filter((node) => getComputedStyle(node).animationName !== "none").length,
      }));
      expect(running).toBe(0);
      expect(named).toBe(0);
    });
  });

  test.describe("by default", () => {
    test.use({ reducedMotion: "no-preference" });

    test("the panel slides in and its blocks are revealed one after another", async ({ page }) => {
      await page.goto(`${BASE}/?term=attention`);
      const entry = panel(page);
      await expect(entry).toBeVisible();
      await expect(entry.getByRole("heading", { name: "Intuición" })).toBeVisible(); // the blocks arrive after the panel
      // Read from the styles, which stay put once the animations have run their course.
      const { slide, delays } = await entry.evaluate((el) => {
        const delaysOf = (nodes: Element[]) => nodes.map((node) => getComputedStyle(node).animationDelay);
        return {
          slide: getComputedStyle(el).animationName,
          delays: delaysOf([...el.querySelectorAll("h2, h2 ~ div > *")]),
        };
      });
      expect(slide).not.toBe("none");
      // Blocks start at different moments (staggered), not all together.
      expect(new Set(delays).size).toBeGreaterThan(3);
    });
  });
});

/** WCAG relative luminance contrast of two CSS colours as Chrome serialises them (`rgb(...)` or `color(srgb ...)`). */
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

test.describe("Colour, light and dark, with Section colours on and off", () => {
  for (const theme of ["color", "light", "dark"] as const) {
    for (const colours of [false, true]) {
      test(`stays readable in ${theme} with Section colours ${colours ? "on" : "off"}`, async ({ page }) => {
        // The system's own scheme is beside the point: the stored theme decides.
        await page.emulateMedia({ colorScheme: theme === "dark" ? "light" : "dark" });
        await page.addInitScript(
          ([stored, on]) => {
            localStorage.setItem("dld-theme", stored!);
            localStorage.setItem("dld-colour-by-section", on!);
          },
          [theme, colours ? "1" : "0"],
        );
        const entry = await openedTerm(page, "", "attention");

        const styles = await entry.evaluate((el) => {
          const pick = (selector: string) => {
            const node = el.querySelector(selector)!;
            return getComputedStyle(node).color;
          };
          return {
            background: getComputedStyle(el).backgroundColor,
            title: pick("h2"),
            short: pick("h2 ~ div p"),
            label: pick("h3"),
            link: pick("nav a"),
          };
        });
        expect(contrast(styles.title, styles.background)).toBeGreaterThan(4.5);
        expect(contrast(styles.short, styles.background)).toBeGreaterThan(4.5);
        expect(contrast(styles.label, styles.background)).toBeGreaterThan(4.5);
        expect(contrast(styles.link, styles.background)).toBeGreaterThan(4.5);

        // With colours on the panel takes its Section's colour; with them off it stays the theme's panel colour.
        const themePanel = await page.evaluate(() => {
          const probe = document.createElement("div");
          probe.style.background = "var(--panel)";
          document.body.append(probe);
          const colour = getComputedStyle(probe).backgroundColor;
          probe.remove();
          return colour;
        });
        if (colours) expect(styles.background).not.toBe(themePanel);
        else expect(styles.background).toBe(themePanel);
      });
    }
  }
});
