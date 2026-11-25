// Pure search over the Terms' names and definitions, No DOM, no React.
// The same code builds nothing at runtime: the index itself is built at deploy time (`src/site/search-index.ts`).

/** One Term in a language's search index: its name, and its short and full definition as plain text. */
export interface SearchEntry {
  slug: string;
  name: string;
  text: string;
}

/** Lowercases and strips accents, so "atencion" finds "atención" (and the reverse). */
export function normalize(text: string): string {
  return text.normalize("NFD").replace(/\p{M}+/gu, "").toLowerCase().trim();
}

/**
 * The slugs of the Terms that match `query`, or null when the query is blank (nothing to search).
 * Every word of the query must appear in the Term's name or definition, in any order. Terms whose
 * name matches come first; ties keep the order of `entries` (dictionary order).
 */
export function search(entries: readonly SearchEntry[], query: string): string[] | null {
  const words = normalize(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return null;

  const ranked: { slug: string; rank: number; index: number }[] = [];
  entries.forEach(({ slug, name, text }, index) => {
    const inName = normalize(name);
    const inText = normalize(text);
    if (!words.every((word) => inName.includes(word) || inText.includes(word))) return;
    ranked.push({ slug, rank: words.every((word) => inName.includes(word)) ? 0 : 1, index });
  });
  return ranked.sort((a, b) => a.rank - b.rank || a.index - b.index).map(({ slug }) => slug);
}
