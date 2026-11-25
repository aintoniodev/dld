import { appendFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { BASE, buildSite, copyFixture, scratchDir, serveSite } from "./helpers.ts";

// The feed's scroll behaviour needs more than one Paper, and the real content has one. So this spec builds the
// fixture content plus a second Paper (in a scratch copy: the fixtures and the real content are untouched).
test.describe.configure({ mode: "serial", timeout: 180_000 });
test.use({ viewport: { width: 1000, height: 700 } });

const FIRST = "attention-is-all-you-need";
const SECOND = "dropout-a-simple-way";

let origin = "";
let close = async () => {};

test.beforeAll(async () => {
  test.setTimeout(180_000); // A whole site build.
  const content = await copyFixture();
  await writeFile(
    join(content, "papers", `${SECOND}.yaml`),
    "title: Dropout, a Simple Way\nauthors: [Nitish Srivastava, Geoffrey Hinton]\nyear: 2014\nurl: https://jmlr.org/papers/v15/srivastava14a.html\nadded: 2026-11-22\n",
  );
  await appendFile(join(content, "terms", "dropout", "meta.yaml"), `papers: [${SECOND}]\n`);

  const out = join(await scratchDir(), "dist");
  const build = await buildSite(content, out);
  expect(build.ok, build.output).toBe(true);
  ({ origin, close } = await serveSite(out));
});

test.afterAll(async () => close());

const LANGUAGES = [
  { code: "es", prefix: BASE, other: "English", otherPrefix: `${BASE}/en` },
  { code: "en", prefix: `${BASE}/en`, other: "Español", otherPrefix: BASE },
] as const;

for (const { code, prefix, other, otherPrefix } of LANGUAGES) {
  test.describe(`papers feed (${code})`, () => {
    test("shows one Paper per screen, in order, with its Terms as pills", async ({ page }) => {
      await page.goto(`${origin}${prefix}/papers/`);

      const items = page.getByRole("article");
      await expect(items).toHaveCount(2);
      await expect(items.getByRole("heading", { level: 2 })).toHaveText(["Attention Is All You Need", "Dropout, a Simple Way"]);

      const height = await items.first().evaluate((el) => el.getBoundingClientRect().height);
      const feed = await page.getByRole("region").first().evaluate((el) => el.clientHeight);
      expect(Math.round(height)).toBe(feed);

      const second = items.nth(1);
      await expect(second).toContainText("Nitish Srivastava");
      await expect(second).toContainText("2014");
      await expect(second).toContainText("2026-11-22");
      await expect(second.getByRole("list").getByRole("link")).toHaveText(["Dropout"]);
      await expect(second.getByRole("link", { name: "Dropout", exact: true })).toHaveAttribute("href", `${prefix}/terms/dropout/`);
    });

    test("scrolling to the next Paper updates the URL, and scrolling back restores it", async ({ page }) => {
      await page.goto(`${origin}${prefix}/papers/`);
      const feed = page.getByRole("region").first();
      const second = page.getByRole("article").nth(1);

      await feed.evaluate((el) => el.scrollTo({ top: el.clientHeight, behavior: "instant" }));
      await expect(page).toHaveURL(`${origin}${prefix}/papers/${SECOND}/`);

      await feed.evaluate((el) => el.scrollTo({ top: 0, behavior: "instant" }));
      await expect(page).toHaveURL(`${origin}${prefix}/papers/${FIRST}/`);
      await expect(second).not.toBeInViewport();
    });

    test("the keyboard moves between Papers and the URL follows", async ({ page }) => {
      await page.goto(`${origin}${prefix}/papers/`);
      await page.getByRole("region").first().focus();

      await page.keyboard.press("PageDown");
      await expect(page).toHaveURL(`${origin}${prefix}/papers/${SECOND}/`);
    });

    test("the language toggle follows the Paper on screen", async ({ page }) => {
      await page.goto(`${origin}${prefix}/papers/`);
      await page.getByRole("region").first().evaluate((el) => el.scrollTo({ top: el.clientHeight, behavior: "instant" }));
      await expect(page).toHaveURL(`${origin}${prefix}/papers/${SECOND}/`);

      await expect(page.getByRole("link", { name: other })).toHaveAttribute("href", `${otherPrefix}/papers/${SECOND}/`);
    });
  });
}

test.describe("papers feed motion", () => {
  test("keeps snap scrolling, and is smooth only when motion is allowed", async ({ browser }) => {
    for (const [reducedMotion, behaviour] of [["reduce", "auto"], ["no-preference", "smooth"]] as const) {
      const context = await browser.newContext({ reducedMotion });
      const page = await context.newPage();
      await page.goto(`${origin}${BASE}/papers/`);
      const styles = await page.getByRole("region").first().evaluate((el) => {
        const style = getComputedStyle(el);
        return { snap: style.scrollSnapType, behaviour: style.scrollBehavior };
      });
      expect(styles.snap).toBe("y mandatory");
      expect(styles.behaviour).toBe(behaviour);
      await context.close();
    }
  });

  test("a Paper page works too, and has no inline scripts", async ({ page }) => {
    await page.goto(`${origin}${BASE}/en/papers/${SECOND}/`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Dropout, a Simple Way");
    expect(await page.locator("script:not([src])").count()).toBe(0);
  });
});
