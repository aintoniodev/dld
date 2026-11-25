// Section colours: each Section gets one of a fixed palette, by its position in dictionary order.
// The palette itself lives in `styles/tokens.css`: `--section-N` for marks on the page (with a dark-theme variant),
// and `--section-N-bg` / `--section-N-ink` for a Section's panel (a background and an ink that contrasts with it).
// This module only decides which Section gets which.

/** How many colours `tokens.css` defines. */
export const PALETTE_SIZE = 8;

const colourAt = (index: number) => `var(--section-${index % PALETTE_SIZE})`;

/** The panel background and the contrasting ink for the Section at `index` in dictionary order. */
export function sectionPanel(index: number): { background: string; ink: string } {
  const slot = index % PALETTE_SIZE;
  return { background: `var(--section-${slot}-bg)`, ink: `var(--section-${slot}-ink)` };
}

/** Section slug → CSS colour. Stable: a Section keeps its colour when Sections are added after it. */
export function sectionColours(sections: readonly string[]): Record<string, string> {
  return Object.fromEntries(sections.map((slug, index) => [slug, colourAt(index)]));
}

export interface LegendEntry {
  slug: string;
  name: string;
  colour: string;
}

/** The legend: every Section that has at least one Term, in dictionary order, with its name and colour. */
export function legendEntries(
  sections: readonly string[],
  terms: Readonly<Record<string, { section: string; sectionName: string }>>,
): LegendEntry[] {
  const names = new Map<string, string>();
  for (const { section, sectionName } of Object.values(terms)) names.set(section, sectionName);
  const colours = sectionColours(sections);
  return sections.flatMap((slug) => {
    const name = names.get(slug);
    const colour = colours[slug];
    return name !== undefined && colour !== undefined ? [{ slug, name, colour }] : [];
  });
}
