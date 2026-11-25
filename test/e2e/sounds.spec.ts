import { expect, test, type Page } from "@playwright/test";
import { clickNode, panel } from "./graph-helpers.ts";
import { BASE } from "./helpers.ts";

// Interface sounds: silent before the first gesture, played on typing, selecting and moving between Terms,
// and switched off (and remembered) from the settings menu.
test.use({ reducedMotion: "reduce" });

/** Counts every oscillator the page starts, and every audio context it makes, so a test can tell whether a sound played. */
async function listenForSounds(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { __tones: number; __contexts: number };
    w.__tones = 0;
    w.__contexts = 0;
    const original = AudioContext.prototype.createOscillator;
    AudioContext.prototype.createOscillator = function (this: AudioContext) {
      w.__tones++;
      return original.call(this);
    };
    const Original = window.AudioContext;
    window.AudioContext = class extends Original {
      constructor(options?: AudioContextOptions) {
        super(options);
        w.__contexts++;
      }
    };
  });
}
const tones = (page: Page) => page.evaluate(() => (window as unknown as { __tones: number }).__tones);
const contexts = (page: Page) => page.evaluate(() => (window as unknown as { __contexts: number }).__contexts);

const sound = (page: Page) => page.getByRole("group", { name: "Ajustes", exact: true }).getByRole("button", { name: "Silenciar", exact: true });
async function soundSwitch(page: Page) {
  const trigger = page.getByRole("button", { name: "Ajustes", exact: true });
  if ((await trigger.getAttribute("aria-expanded")) !== "true") await trigger.click();
  return sound(page);
}

test("no audio plays, or is even set up, before the first user gesture", async ({ page }) => {
  await listenForSounds(page);
  await page.goto(`${BASE}/?term=attention`);
  await expect(panel(page)).toBeVisible();

  // Moving to another Term without touching the page (a script, not the reader) stays silent.
  await page.evaluate(() => {
    history.pushState(null, "", "?term=softmax");
    dispatchEvent(new PopStateEvent("popstate"));
  });
  await expect(panel(page).getByRole("heading", { level: 2, name: "Softmax" })).toBeVisible();
  // The explorer reacts to the Term change in an effect, and that is where it would play a sound. The language toggle
  // is brought up to date by the next effect in the same pass, so once it carries the new Term the sound effect has run too.
  await expect(page.getByRole("link", { name: "English" })).toHaveAttribute("href", /term=softmax/);
  expect(await tones(page)).toBe(0);
  expect(await contexts(page)).toBe(0);

  // The first key press is the gesture; the Term it moves to is heard.
  await page.keyboard.press("ArrowRight");
  await expect.poll(() => tones(page)).toBeGreaterThan(0);
});

test("selecting a Term and moving between Terms are heard", async ({ page }) => {
  await listenForSounds(page);
  await page.goto(`${BASE}/`);
  expect(await tones(page)).toBe(0);

  await clickNode(page, "attention");
  await expect(panel(page)).toBeVisible();
  await expect.poll(() => tones(page)).toBeGreaterThan(0);

  const afterSelect = await tones(page);
  await page.keyboard.press("ArrowRight");
  await expect.poll(() => tones(page)).toBeGreaterThan(afterSelect);
});

test("typing in the search box is heard", async ({ page }) => {
  await listenForSounds(page);
  await page.goto(`${BASE}/`);
  const box = page.getByRole("searchbox", { name: "Buscar términos" });
  await expect(box).toBeVisible();
  expect(await tones(page)).toBe(0);

  await box.pressSequentially("soft");

  // One short tone per key; poll, since each is played from the input handler and the audio set-up is asynchronous.
  await expect.poll(() => tones(page)).toBeGreaterThanOrEqual(4);
});

test("the sound switch turns every sound off and the choice is remembered across reloads", async ({ page }) => {
  await listenForSounds(page);
  await page.goto(`${BASE}/`);
  await expect(await soundSwitch(page)).toHaveAttribute("aria-pressed", "false"); // on by default

  await (await soundSwitch(page)).click();
  await expect(await soundSwitch(page)).toHaveAttribute("aria-pressed", "true");

  await page.reload();
  await expect(await soundSwitch(page)).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Ajustes", exact: true }).click(); // close the menu

  const heard = await tones(page);
  await page.getByRole("searchbox", { name: "Buscar términos" }).pressSequentially("soft");
  await clickNode(page, "attention");
  await expect(panel(page)).toBeVisible();
  await page.keyboard.press("ArrowRight");
  // Each of these would play a sound if it weren't muted. Wait until the Term has really moved on, and the explorer's
  // effects for it have run (the language toggle carries the new Term), so "no new tone" is about something that happened.
  await expect(page.getByRole("link", { name: "English" })).toHaveAttribute("href", /term=(?!attention(&|$))/);
  expect(await tones(page)).toBe(heard);

  await (await soundSwitch(page)).click(); // back on
  await page.reload();
  await expect(await soundSwitch(page)).toHaveAttribute("aria-pressed", "false");
});
