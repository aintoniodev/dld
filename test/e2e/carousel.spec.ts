import { expect, test, type Page } from "@playwright/test";
import { canvas, listedSlugs, panel } from "./graph-helpers.ts";
import { BASE } from "./helpers.ts";

// The phone layout: under about 800px the panel is a horizontal snap carousel of Terms in Section order, with the graph behind it.
// A swipe is a real touch drag sent through Chromium's input pipeline (touch start, moves, end), so the browser's own
// scrolling and scroll-snap do the settling, as on a phone.

test.use({ viewport: { width: 375, height: 667 }, hasTouch: true, isMobile: true });

async function swipe(page: Page, direction: "next" | "previous") {
  const session = await page.context().newCDPSession(page);
  const box = (await panel(page).boundingBox())!;
  const y = box.y + box.height / 2;
  const start = box.x + box.width * (direction === "next" ? 0.8 : 0.2);
  const step = direction === "next" ? -26 : 26;
  await session.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: start, y }] });
  for (let move = 1; move <= 10; move++) {
    await session.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: start + move * step, y }] });
    await page.waitForTimeout(16);
  }
  await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await session.detach();
}

const nameOf = async (page: Page, slug: string): Promise<string> => {
  // The index JSON carries every Term's name; its content is fetched per Term when opened.
  const data = (await (await page.request.get(`${BASE}/data/es.json`)).json()) as { nodes: { slug: string; name: string }[] };
  return data.nodes.find((node) => node.slug === slug)!.name;
};

for (const reducedMotion of ["reduce", "no-preference"] as const) {
  test.describe(`swiping with ${reducedMotion === "reduce" ? "reduced" : "full"} motion`, () => {
    test.use({ reducedMotion });

    test("a swipe moves to the next or previous Term and keeps the heading and ?term= in step", async ({ page }) => {
      await page.goto(`${BASE}/?term=attention`);
      const slugs = await listedSlugs(page);
      const at = slugs.indexOf("attention");
      const heading = panel(page).getByRole("heading", { level: 2 });
      await expect(heading).toHaveText("Attention");

      await swipe(page, "next");
      await expect(page).toHaveURL(`${BASE}/?term=${slugs[at + 1]}`);
      await expect(heading).toHaveText(await nameOf(page, slugs[at + 1]!));

      await swipe(page, "previous");
      await expect(page).toHaveURL(`${BASE}/?term=attention`);
      await expect(heading).toHaveText("Attention");
      await swipe(page, "previous");
      await expect(page).toHaveURL(`${BASE}/?term=${slugs[at - 1]}`);
      await expect(heading).toHaveText(await nameOf(page, slugs[at - 1]!));
    });
  });
}

test("opening ?term= lands on that Term, even deep in the dictionary", async ({ page }) => {
  await page.goto(`${BASE}/`);
  const slugs = await listedSlugs(page);
  const last = slugs[slugs.length - 1]!;
  await page.goto(`${BASE}/?term=${last}`);
  await expect(panel(page).getByRole("heading", { level: 2 })).toHaveText(await nameOf(page, last));
  await expect(panel(page).getByRole("heading", { level: 2 })).toBeInViewport();
  await expect(panel(page).getByText(`${slugs.length} / ${slugs.length}`)).toBeVisible();
});

test("it is one region over the graph, which stays in view behind it @webgl", async ({ page }) => {
  await page.goto(`${BASE}/?term=attention`);
  await expect(panel(page)).toHaveCount(1);
  const box = (await panel(page).boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(375);
  const graphBox = (await canvas(page).boundingBox())!;
  expect(graphBox.y).toBeLessThan(box.y); // some of the graph shows above the sheet
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test("the pager buttons and the close button still work", async ({ page }) => {
  await page.goto(`${BASE}/?term=attention`);
  const slugs = await listedSlugs(page);
  const at = slugs.indexOf("attention");
  await panel(page).getByRole("button", { name: "Término siguiente" }).click();
  await expect(page).toHaveURL(`${BASE}/?term=${slugs[at + 1]}`);
  await expect(panel(page).getByRole("heading", { level: 2 })).toHaveText(await nameOf(page, slugs[at + 1]!));

  await page.goBack();
  await expect(page).toHaveURL(`${BASE}/?term=attention`);
  await expect(panel(page).getByRole("heading", { level: 2 })).toHaveText("Attention");

  await panel(page).getByRole("button", { name: "Cerrar" }).click();
  await expect(panel(page)).toHaveCount(0);
  await expect(page).toHaveURL(`${BASE}/`);
});

test("a link to another Term inside the panel moves the carousel there", async ({ page }) => {
  await page.goto(`${BASE}/?term=attention`);
  await // The slides that are not open are hidden from the accessibility tree, so this is the open Term's link.
  await panel(page).getByRole("link", { name: "softmax", exact: true }).first().click();
  await expect(page).not.toHaveURL(`${BASE}/?term=attention`);
  const slug = new URL(page.url()).searchParams.get("term")!;
  await expect(panel(page).getByRole("heading", { level: 2 })).toHaveText(await nameOf(page, slug));
  await expect(panel(page).getByRole("heading", { level: 2 })).toBeInViewport();
});
