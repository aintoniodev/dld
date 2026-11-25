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

describe("theme tokens", () => {
  it("defines the light and the dark palettes from the spec", () => {
    expect(token(tokens, "--bg")).toBe("#eaeae8");
    expect(token(tokens, "--fg")).toBe("#1a1a19");
    expect(token(tokens, "--panel")).toBe("#f2f2f0");
    const dark = tokens.slice(tokens.indexOf("prefers-color-scheme: dark"));
    expect(token(dark, "--bg")).toBe("#070707");
    expect(token(dark, "--raised")).toBe("#121212");
    expect(token(dark, "--fg")).toBe("#f2f1ed");
    expect(token(dark, "--body")).toBe("#d9d8d3");
    expect(token(dark, "--muted")).toBe("#a8a7a2");
    expect(token(dark, "--line")).toBe("#2e2e2c");
  });

  it("sets the dark palette both for a dark system and for an explicit dark choice", () => {
    expect(tokens).toMatch(/prefers-color-scheme: dark\)\s*{\s*:root:not\(\[data-theme="light"\]\)/);
    expect(tokens).toMatch(/:root\[data-theme="dark"\]/);
  });

  it("gives all eight Sections a colour, a panel background and an ink that reads on it", () => {
    expect(PALETTE_SIZE).toBe(8);
    const copied = ["#4500b3", "#eb4347", "#9dd395", "#d3c2fe", "#0f7a6b", "#ffd23f", "#2d3dcf"];
    for (let i = 0; i < PALETTE_SIZE; i++) {
      const background = token(tokens, `--section-${i}-bg`);
      const ink = token(tokens, `--section-${i}-ink`);
      expect(contrast(background, ink), `section ${i}`).toBeGreaterThanOrEqual(4.5);
      if (i < copied.length) expect(background.toLowerCase()).toBe(copied[i]);
    }
    expect(copied).not.toContain(token(tokens, "--section-7-bg").toLowerCase());
  });

  it("hands out a Section's panel colours by its position, reusing the palette beyond eight", () => {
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
