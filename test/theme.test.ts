import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { PALETTE_SIZE, sectionPanel } from "../src/graph/sections.ts";
import { UI } from "../src/site/i18n.ts";

const tokens = readFileSync(join(import.meta.dirname, "..", "src", "styles", "tokens.css"), "utf8");

/** The value a custom property is given in a block of CSS, e.g. `--section-0-bg`. */
function token(css: string, name: string): string {
  const match = css.match(new RegExp(`${name}:\\s*(#[0-9a-fA-F]{6})\\b`));
  if (!match) throw new Error(`token ${name} not found`);
  return match[1]!;
}

function luminance(hex: string): number {
  const channels = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const [r, g, b] = channels.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

/** A theme's block of tokens: the page's `:root` for Colour, `:root[data-theme="…"]` for the others. */
function themeBlock(name: "color" | "light" | "dark"): string {
  const start = name === "color" ? tokens.indexOf(":root {") : tokens.indexOf(`:root[data-theme="${name}"] {`);
  if (start < 0) throw new Error(`theme ${name} not found`);
  return tokens.slice(start, tokens.indexOf("\n}", start));
}

/** A translucent white or ink over a background, as the colour it ends up on screen. */
function over(rgba: string, background: string): string {
  const match = rgba.match(/rgb\((\d+) (\d+) (\d+) \/ (\d+)%\)/);
  if (!match) throw new Error(`not an rgb() with alpha: ${rgba}`);
  const alpha = Number(match[4]) / 100;
  const out = [1, 2, 3].map((i, channel) => Math.round(Number(match[i]) * alpha + parseInt(background.slice(1 + channel * 2, 3 + channel * 2), 16) * (1 - alpha)));
  return `#${out.map((v) => v.toString(16).padStart(2, "0")).join("")}`;
}

describe("theme tokens", () => {
  it("defines the Colour palette, white on deep purple, as the default", () => {
    const color = themeBlock("color");
    expect(token(color, "--bg")).toBe("#4500b3");
    expect(token(color, "--fg")).toBe("#ffffff");
    expect(tokens).not.toMatch(/prefers-color-scheme/);
  });

  it("keeps the light and the dark palettes from the spec", () => {
    const light = themeBlock("light");
    expect(token(light, "--bg")).toBe("#eaeae8");
    expect(token(light, "--fg")).toBe("#1a1a19");
    expect(token(light, "--panel")).toBe("#f2f2f0");
    const dark = themeBlock("dark");
    expect(token(dark, "--bg")).toBe("#070707");
    expect(token(dark, "--raised")).toBe("#121212");
    expect(token(dark, "--fg")).toBe("#f2f1ed");
    expect(token(dark, "--body")).toBe("#d9d8d3");
    expect(token(dark, "--muted")).toBe("#a8a7a2");
    expect(token(dark, "--line")).toBe("#2e2e2c");
  });

  it("reads in Colour: text pairs reach 4.5:1, rules and the focus ring 3:1", () => {
    const color = themeBlock("color");
    const [bg, panel, surface, surface2] = ["--bg", "--panel", "--surface", "--surface-2"].map((name) => token(color, name)) as [string, string, string, string];
    const [fg, body, muted, accent] = ["--fg", "--body", "--muted", "--accent"].map((name) => token(color, name)) as [string, string, string, string];
    for (const ground of [bg, panel, surface]) {
      for (const ink of [fg, body, muted, accent]) expect(contrast(ink, ground), `${ink} on ${ground}`).toBeGreaterThanOrEqual(4.5);
    }
    // On the hover fill only the text that sits on it has to read.
    expect(contrast(fg, surface2)).toBeGreaterThanOrEqual(4.5);
    // Inverted buttons: the page's purple on white, and on the accent.
    expect(contrast(bg, fg)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(bg, accent)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(panel, fg)).toBeGreaterThanOrEqual(4.5);
    // The strong rule (borders of controls, pills) and the focus ring against the grounds they sit on.
    const strong = color.match(/--line-strong:\s*(rgb\([^)]*\))/)![1]!;
    for (const ground of [bg, panel]) {
      expect(contrast(over(strong, ground), ground), `rule on ${ground}`).toBeGreaterThanOrEqual(3);
      expect(contrast(accent, ground), `focus on ${ground}`).toBeGreaterThanOrEqual(3);
    }
  });

  it("uses no other hue than purple and white in Colour", () => {
    const color = themeBlock("color");
    for (const name of ["--bg", "--panel", "--surface", "--surface-2", "--fg", "--body", "--muted", "--accent", "--mark-bg", "--mark-ink"]) {
      const hex = token(color, name);
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];
      // A tint or shade of #4500b3 or a white: green stays below red, and blue is the strongest channel.
      expect(g, name).toBeLessThanOrEqual(r);
      expect(b, name).toBeGreaterThanOrEqual(r);
    }
  });

  it("keeps every Section mark visible on the Colour page (3:1), the Sections' own hues apart from purple", () => {
    const bg = token(themeBlock("color"), "--bg");
    for (let i = 0; i < PALETTE_SIZE; i++) {
      const block = tokens.slice(tokens.indexOf(`--section-${i}:`));
      const mark = block.match(new RegExp(`^--section-${i}:\\s*(#[0-9a-fA-F]{6}|var\\(--section-${i}-bg\\))`))?.[1];
      const colour = !mark || mark.startsWith("var") ? token(tokens, `--section-${i}-bg`) : mark;
      expect(contrast(colour, bg), `section ${i}`).toBeGreaterThanOrEqual(3);
    }
  });

  it("gives all twelve Sections a colour, a panel background and an ink that reads on it", () => {
    expect(PALETTE_SIZE).toBe(12);
    const copied = ["#4500b3", "#eb4347", "#9dd395", "#d3c2fe", "#0f7a6b", "#ffd23f", "#2d3dcf"];
    for (let i = 0; i < PALETTE_SIZE; i++) {
      const background = token(tokens, `--section-${i}-bg`);
      const ink = token(tokens, `--section-${i}-ink`);
      expect(contrast(background, ink), `section ${i}`).toBeGreaterThanOrEqual(4.5);
      if (i < copied.length) expect(background.toLowerCase()).toBe(copied[i]);
    }
    expect(copied).not.toContain(token(tokens, "--section-7-bg").toLowerCase());
  });

  it("hands out a Section's panel colours by its position, reusing the palette beyond twelve", () => {
    expect(sectionPanel(1)).toEqual({ background: "var(--section-1-bg)", ink: "var(--section-1-ink)" });
    expect(sectionPanel(PALETTE_SIZE + 1)).toEqual(sectionPanel(1));
  });
});

describe("About copy", () => {
  it("credits the design to The AI Coding Dictionary and says the texts are the author's own, in both languages", () => {
    for (const lang of ["es", "en"] as const) {
      const text = `${UI[lang].aboutIntro} ${UI[lang].aboutHow} ${UI[lang].aboutInspiration}`;
      expect(text).toContain("Matt Pocock");
      expect(text).toContain("AI Hero");
      expect(UI[lang].aboutInspiration).toContain("{link}");
    }
  });
});
