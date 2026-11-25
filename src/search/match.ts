// Pure search over the Terms' names and definitions, and the `?q=` URL state. No DOM, no React.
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

/** The most Terms a search returns. */
export const MAX_RESULTS = 15;
/** A match scoring below this fraction of the best match is dropped as noise. */
export const RELATIVE_CUTOFF = 0.4;

/** A match in a Term's name counts this much more than the same match in its definition. */
const NAME_WEIGHT = 1.5;

const tokens = (text: string) => normalize(text).split(/[^\p{L}\p{N}]+/u).filter(Boolean);

/** Edit distance counting a swap of two neighbouring letters as one slip, so "dropuot" is one off "dropout". */
function distance(a: string, b: string): number {
  const rows: number[][] = Array.from({ length: a.length + 1 }, (_, i) => [i, ...new Array<number>(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) rows[0]![j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let best = Math.min(rows[i - 1]![j]! + 1, rows[i]![j - 1]! + 1, rows[i - 1]![j - 1]! + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) best = Math.min(best, rows[i - 2]![j - 2]! + 1);
      rows[i]![j] = best;
    }
  }
  return rows[a.length]![b.length]!;
}

/** How many slips a word of this length may have: none for short words, which would match everything. */
const allowedSlips = (length: number) => (length <= 3 ? 0 : length <= 8 ? 1 : 2);

/** How well one query word matches one word of the text: 1 exact, 0.9 a start, 0.5 a misspelling; 0 none. */
function wordScore(word: string, token: string): number {
  if (token === word) return 1;
  if (token.startsWith(word)) return 0.9;
  const slips = allowedSlips(word.length);
  if (slips === 0) return 0;
  if (distance(word, token) <= slips) return 0.5;
  // Half-typed and misspelt: "transfo" against "transformer" compares with its first letters only.
  if (token.length > word.length && distance(word, token.slice(0, word.length)) <= slips) return 0.45;
  return 0;
}

/** The best score of `word` over the words of one text; whole-text containment (e.g. "self-attention") is a fallback. */
function bestScore(word: string, whole: string, parts: readonly string[]): number {
  let best = 0;
  for (const part of parts) {
    best = Math.max(best, wordScore(word, part));
    if (best === 1) return 1;
  }
  return best === 0 && word.length >= 3 && whole.includes(word) ? 0.6 : best;
}

/**
 * The slugs of the best Terms for `query`, or null when the query is blank (nothing to search).
 * Every word of the query must match the Term's name or definition, in any order, as the whole word, the start of
 * a word, or a word with a small misspelling; accents and case don't matter. A match in the name counts more.
 * Terms come best first (ties keep the order of `entries`, the dictionary order), weak matches next to a much
 * better one are dropped, and at most {@link MAX_RESULTS} are returned.
 */
export function search(entries: readonly SearchEntry[], query: string): string[] | null {
  const words = normalize(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return null;

  const scored: { slug: string; score: number; index: number }[] = [];
  entries.forEach(({ slug, name, text }, index) => {
    const inName = normalize(name);
    const nameParts = tokens(name);
    const inText = normalize(text);
    const textParts = tokens(text);
    let total = 0;
    for (const word of words) {
      const score = Math.max(NAME_WEIGHT * bestScore(word, inName, nameParts), bestScore(word, inText, textParts));
      if (score === 0) return;
      total += score;
    }
    scored.push({ slug, score: total / words.length, index });
  });

  scored.sort((a, b) => b.score - a.score || a.index - b.index);
  const floor = (scored[0]?.score ?? 0) * RELATIVE_CUTOFF;
  return scored
    .filter(({ score }) => score >= floor)
    .slice(0, MAX_RESULTS)
    .map(({ slug }) => slug);
}

/** The search text in a query string (`?q=`); "" when absent or blank. */
export function readQueryParam(search: string): string {
  return new URLSearchParams(search).get("q")?.trim() ?? "";
}

/** The query string with `q` set to `query` (or removed when blank); other parameters such as `term` are left alone. */
export function withQueryParam(search: string, query: string): string {
  const params = new URLSearchParams(search);
  if (query.trim() === "") params.delete("q");
  else params.set("q", query);
  const text = params.toString();
  return text ? `?${text}` : "";
}
