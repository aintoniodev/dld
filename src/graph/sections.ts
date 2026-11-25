// Section colours: each Section gets one of a fixed palette, by its position in dictionary order.
// The palette itself lives in `site.css` (`--section-0` … `--section-7`, with a dark-theme variant),
// so the colours follow the reader's colour scheme. This module only decides which Section gets which.

/** How many colours `site.css` defines. */
export const PALETTE_SIZE = 8;

const colourAt = (index: number) => `var(--section-${index % PALETTE_SIZE})`;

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
