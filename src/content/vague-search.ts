// The math behind `pnpm vague`: finds the Terms whose vague words ("replaces", a Spell's "vague") match the words a
// user actually said. Two rankings, lexical and vector, fused by reciprocal rank fusion. Pure or given an `Embedder`,
// so tests use fake vectors and no model. Like every embedding tool here it only suggests (ADR 0007).
import { cosine, roundVector, type VagueIndex } from "./embeddings.ts";
import { InputError, round4, type Embedder, type TermInfo } from "./spell-tools.ts";

/** The constant of reciprocal rank fusion: score = Σ 1 / (RRF_K + rank). */
export const RRF_K = 60;
export const SPELLS_PER_QUERY = 3;
export const CONTAINMENT_SCORE = 0.8;
/** A Spell phrase points at every Term of its Spell, so its match counts less than a Term's own phrase. */
export const SPELL_PHRASE_WEIGHT = 0.6;
/** Below this Jaccard overlap a lexical match is one stray shared word ("falta"), not evidence: it scores 0. */
export const MIN_JACCARD = 0.25;

/** A small stopword list for es and en, already normalised. Negations ("no", "sin", "not") stay: they change the meaning. */
const STOPWORDS = new Set(
  [
    // es
    "el", "la", "los", "las", "un", "una", "unos", "unas", "de", "del", "al", "y", "o", "en", "a", "que", "se", "es", "con", "por", "para",
    "lo", "le", "su", "sus", "mi", "me", "te", "como", "muy", "mas",
    // es: copulas and "looks like" verbs, which carry no meaning of their own in a vague phrase
    "ve", "ven", "veo", "ves", "verse", "parece", "parecen", "queda", "quedan", "esta", "estan", "son", "hay",
    // en
    "the", "an", "of", "to", "and", "or", "in", "on", "is", "are", "it", "its", "this", "that", "for", "with", "be", "do", "does", "doesnt",
    "dont", "my", "i",
    "looks", "look", "seems", "seem", "feels", "feel", "there",
  ],
);

/** Lower case, accents and punctuation gone ("¿Más crudo?" becomes "mas crudo"); apostrophes vanish, so "doesn't" is "doesnt". */
export function normalize(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{M}+/gu, "")
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/**
 * A light stem: drops a plural "s"/"es" and then a final gender vowel, so "cruda", "crudo" and "crudos" all become "crud".
 * Words of 4 letters or fewer stay whole, so "no", "sin" and "raw" are untouched.
 */
export function stem(token: string): string {
  let t = token;
  if (t.length > 4 && t.endsWith("es")) t = t.slice(0, -2);
  else if (t.length > 4 && t.endsWith("s")) t = t.slice(0, -1);
  if (t.length > 4 && /[aoe]$/.test(t)) t = t.slice(0, -1);
  return t;
}

/** Every word of a text, normalised and stemmed, stopwords kept: the form used to test containment. */
function stemmedText(text: string): string {
  return normalize(text).split(" ").filter((token) => token !== "").map(stem).join(" ");
}

/** The distinct content words of a text: normalised, without stopwords, stemmed. */
export function contentTokens(text: string): Set<string> {
  return new Set(normalize(text).split(" ").filter((token) => token !== "" && !STOPWORDS.has(token)).map(stem));
}

/**
 * How lexically close a stored phrase is to a query: 1 when equal after normalising, 0.8 when one contains the other
 * (whole stemmed words, and the contained phrase has a content word), otherwise the Jaccard overlap of their content words.
 */
export function lexicalScore(query: string, phrase: string): number {
  const a = stemmedText(query);
  const b = stemmedText(phrase);
  if (a === "" || b === "") return 0;
  if (a === b) return 1;
  const [shorter, longer] = a.length <= b.length ? [a, b] : [b, a];
  if (` ${longer} `.includes(` ${shorter} `) && contentTokens(shorter).size > 0) return CONTAINMENT_SCORE;
  const x = contentTokens(a);
  const y = contentTokens(b);
  let common = 0;
  for (const token of x) if (y.has(token)) common++;
  const union = x.size + y.size - common;
  const jaccard = union === 0 ? 0 : common / union;
  return jaccard < MIN_JACCARD ? 0 : jaccard;
}

/** Reciprocal rank fusion: each ranking lists slugs best first; a slug scores Σ 1/(k + rank) over the rankings it appears in. */
export function reciprocalRankFusion(rankings: readonly (readonly string[])[], k = RRF_K): Map<string, number> {
  const scores = new Map<string, number>();
  for (const ranking of rankings) ranking.forEach((slug, i) => scores.set(slug, (scores.get(slug) ?? 0) + 1 / (k + i + 1)));
  return scores;
}

/** Slugs by score, best first, ties by slug. */
function byScore<T extends { slug: string }>(items: readonly T[], score: (item: T) => number): T[] {
  return [...items].sort((a, b) => score(b) - score(a) || a.slug.localeCompare(b.slug));
}

// --- Input ------------------------------------------------------------------------------------------------

/** `["phrase", ...]`, at least one non-blank string. */
export function parseVagueQueries(input: unknown): string[] {
  if (!Array.isArray(input) || input.length === 0) throw new InputError("The query file must be a non-empty JSON array of the user's vague phrases");
  return input.map((item, i) => {
    if (typeof item !== "string" || item.trim() === "") throw new InputError(`Query ${i + 1} must be a non-empty string`);
    return item.trim();
  });
}

// --- Search -----------------------------------------------------------------------------------------------

export interface SpellInfo {
  slug: string;
  name: string;
  terms: readonly string[];
}

export interface VagueTermHit {
  slug: string;
  name: string;
  rrf: number;
  lexical: { score: number; phrase: string } | null;
  vector: { cosine: number; phrase: string } | null;
}

export interface VagueQueryResult {
  query: string;
  terms: VagueTermHit[];
  spells: { slug: string; name: string; cosine: number; phrase: string }[];
}

export interface CombinedHit {
  slug: string;
  name: string;
  rrf: number;
  /** The Term's rank (1 is best) in each query's fused ranking, in query order; null if it was not ranked there. */
  ranks: (number | null)[];
}

export interface VagueSearchResult {
  model: string;
  results: VagueQueryResult[];
  combined: CombinedHit[];
}

interface Best {
  score: number;
  phrase: string;
}

function keepBest(best: Map<string, Best>, slug: string, score: number, phrase: string): void {
  const old = best.get(slug);
  if (!old || score > old.score) best.set(slug, { score, phrase });
}

function round6(x: number): number {
  return Math.round(x * 1e6) / 1e6;
}

/**
 * For each query phrase, the Terms whose stored vague phrases are nearest, lexically and by vector, fused by RRF, plus
 * the Spells whose `vague` phrases are nearest; then one `combined` ranking over all the queries. A Spell phrase counts
 * for each of that Spell's `terms`. Each list holds the top `k`; the fusions themselves run over every Term ranked.
 */
export async function searchVague(
  queries: readonly string[],
  index: VagueIndex,
  terms: readonly TermInfo[],
  spells: readonly SpellInfo[],
  embed: Embedder,
  k: number,
): Promise<VagueSearchResult> {
  const names = new Map(terms.map((term) => [term.slug, term.name]));
  const spellsBySlug = new Map(spells.map((spell) => [spell.slug, spell]));
  const targets = (phrase: VagueIndex["phrases"][number]): string[] =>
    phrase.source === "term" ? (names.has(phrase.slug) ? [phrase.slug] : []) : (spellsBySlug.get(phrase.slug)?.terms ?? []).filter((slug) => names.has(slug));

  const vectors = (await embed([...queries])).map(roundVector);
  if (vectors.length !== queries.length) throw new Error(`The embedder returned ${vectors.length} vectors for ${queries.length} texts`);

  const fusedRankings: string[][] = [];
  const results = queries.map((query, qi): VagueQueryResult => {
    const vector = vectors[qi]!;
    const lexical = new Map<string, Best>();
    const nearest = new Map<string, Best>();
    const nearestSpell = new Map<string, Best>();
    for (const phrase of index.phrases) {
      const weight = phrase.source === "spell" ? SPELL_PHRASE_WEIGHT : 1;
      const lex = lexicalScore(query, phrase.text) * weight;
      const rawCos = cosine(vector, phrase.vector);
      const cos = rawCos * weight;
      for (const slug of targets(phrase)) {
        if (lex > 0) keepBest(lexical, slug, lex, phrase.text);
        keepBest(nearest, slug, cos, phrase.text);
      }
      if (phrase.source === "spell" && spellsBySlug.has(phrase.slug)) keepBest(nearestSpell, phrase.slug, rawCos, phrase.text);
    }

    const lexicalRanking = byScore([...lexical].map(([slug, best]) => ({ slug, ...best })), (x) => x.score).map((x) => x.slug);
    const vectorRanking = byScore([...nearest].map(([slug, best]) => ({ slug, ...best })), (x) => x.score).map((x) => x.slug);
    const fused = reciprocalRankFusion([lexicalRanking, vectorRanking]);
    const ranking = byScore([...fused].map(([slug, rrf]) => ({ slug, rrf })), (x) => x.rrf);
    fusedRankings.push(ranking.map((x) => x.slug));

    const hits = ranking.slice(0, k).map(({ slug, rrf }): VagueTermHit => {
      const lex = lexical.get(slug);
      const vec = nearest.get(slug);
      return {
        slug,
        name: names.get(slug)!,
        rrf: round6(rrf),
        lexical: lex ? { score: round4(lex.score), phrase: lex.phrase } : null,
        vector: vec ? { cosine: round4(vec.score), phrase: vec.phrase } : null,
      };
    });
    const nearSpells = byScore([...nearestSpell].map(([slug, best]) => ({ slug, ...best })), (x) => x.score)
      .slice(0, SPELLS_PER_QUERY)
      .map((x) => ({ slug: x.slug, name: spellsBySlug.get(x.slug)!.name, cosine: round4(x.score), phrase: x.phrase }));
    return { query, terms: hits, spells: nearSpells };
  });

  const combinedScores = reciprocalRankFusion(fusedRankings);
  const combined = byScore([...combinedScores].map(([slug, rrf]) => ({ slug, rrf })), (x) => x.rrf)
    .slice(0, k)
    .map(({ slug, rrf }): CombinedHit => ({
      slug,
      name: names.get(slug)!,
      rrf: round6(rrf),
      ranks: fusedRankings.map((ranking) => {
        const at = ranking.indexOf(slug);
        return at === -1 ? null : at + 1;
      }),
    }));
  return { model: index.model, results, combined };
}
