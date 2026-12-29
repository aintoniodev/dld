// The math behind `pnpm neighbors`, `pnpm rank` and `pnpm concentration`, the tools op-spells uses to draft and
// review Spells. Everything here is pure or takes an injected `Embedder`, so tests use fake vectors and no model.
import { cosine, roundVector, type Embeddings } from "./embeddings.ts";
import type { Spell } from "./index.ts";

/** Embeds texts into unit vectors with the same model, pooling and normalisation as `pnpm embed`. */
export type Embedder = (texts: string[]) => Promise<number[][]>;

/** Thrown for bad input; the CLIs print the message and exit 1. */
export class InputError extends Error {}

export const DEFAULT_K = 8;
export const DEFAULT_C = Math.SQRT2;
export const DEFAULT_LAMBDA = 0.7;
export const NEAR_DUPLICATE_COSINE = 0.9;
const DECIMALS = 4;

export function round4(x: number): number {
  const factor = 10 ** DECIMALS;
  return Math.round(x * factor) / factor;
}

/** What is embedded for an item that is not a stored Term. */
export function queryText(item: { name: string; definition: string }): string {
  return `${item.name}. ${item.definition}`;
}

// --- Input ------------------------------------------------------------------------------------------------

export interface Query {
  name: string;
  definition: string;
}

export interface PoolItem extends Query {
  relevance: number;
  slug?: string;
}

function asObject(value: unknown, where: string): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new InputError(`${where} must be an object`);
  }
  return value as Record<string, unknown>;
}

function text(raw: Record<string, unknown>, field: string, where: string): string {
  const value = raw[field];
  if (typeof value !== "string" || value.trim() === "") throw new InputError(`${where}: "${field}" must be a non-empty string`);
  return value.trim();
}

/** `[{name, definition}]`, at least one. */
export function parseQueries(input: unknown): Query[] {
  if (!Array.isArray(input) || input.length === 0) {
    throw new InputError("The query file must be a non-empty JSON array of {name, definition}");
  }
  return input.map((item, i) => {
    const where = `Query ${i + 1}`;
    const raw = asObject(item, where);
    return { name: text(raw, "name", where), definition: text(raw, "definition", where) };
  });
}

/** `[{name, definition, relevance, slug?}]`, at least one; slugs are checked against the Terms by `rank`. */
export function parsePool(input: unknown): PoolItem[] {
  if (!Array.isArray(input) || input.length === 0) {
    throw new InputError("The pool file must be a non-empty JSON array of {name, definition, relevance, slug?}");
  }
  const seen = new Set<string>();
  return input.map((item, i) => {
    const raw = asObject(item, `Pool item ${i + 1}`);
    const name = text(raw, "name", `Pool item ${i + 1}`);
    const where = `Pool item ${i + 1} ("${name}")`;
    const definition = text(raw, "definition", where);
    const relevance = raw["relevance"];
    if (typeof relevance !== "number" || !Number.isFinite(relevance) || relevance < 0 || relevance > 1) {
      throw new InputError(`${where}: "relevance" must be a number between 0 and 1, not ${JSON.stringify(relevance)}`);
    }
    const result: PoolItem = { name, definition, relevance };
    if (raw["slug"] !== undefined) {
      const slug = raw["slug"];
      if (typeof slug !== "string" || slug.trim() === "") throw new InputError(`${where}: "slug" must be a non-empty string`);
      if (seen.has(slug)) throw new InputError(`${where}: slug "${slug}" appears twice in the pool`);
      seen.add(slug);
      result.slug = slug;
    }
    return result;
  });
}

export function parseNumber(label: string, value: string | undefined, fallback: number, min: number, max: number): number {
  if (value === undefined) return fallback;
  const n = Number(value);
  if (value.trim() === "" || !Number.isFinite(n) || n < min || n > max) {
    throw new InputError(`${label} must be a number between ${min} and ${max}, not "${value}"`);
  }
  return n;
}

export function parsePositiveInt(label: string, value: string | undefined, fallback: number): number {
  if (value === undefined) return fallback;
  const n = Number(value);
  if (value.trim() === "" || !Number.isInteger(n) || n < 1) throw new InputError(`${label} must be a whole number of at least 1, not "${value}"`);
  return n;
}

// --- Casts ------------------------------------------------------------------------------------------------

/** How many Spells cast each Term (`terms` only; `alsoConsidered` does not count). Terms never cast are absent. */
export function castCounts(spells: readonly Pick<Spell, "terms">[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const spell of spells) for (const slug of new Set(spell.terms)) counts.set(slug, (counts.get(slug) ?? 0) + 1);
  return counts;
}

// --- Neighbours -------------------------------------------------------------------------------------------

export interface TermInfo {
  slug: string;
  name: string;
}

export interface NeighbourResult {
  query: string;
  neighbors: { slug: string; name: string; cosine: number; n: number }[];
}

/** Embeds the queries; the vectors are rounded like the stored ones, so a Term compared with itself scores 1. */
async function embedAll(embed: Embedder, items: readonly Query[]): Promise<number[][]> {
  const vectors = await embed(items.map(queryText));
  if (vectors.length !== items.length) throw new Error(`The embedder returned ${vectors.length} vectors for ${items.length} texts`);
  return vectors.map(roundVector);
}

/** The `k` Terms nearest each query by cosine, best first (ties by slug), with the Term's name and cast count `n`. */
export async function findNeighbours(
  queries: readonly Query[],
  embeddings: Embeddings,
  terms: readonly TermInfo[],
  casts: ReadonlyMap<string, number>,
  embed: Embedder,
  k: number,
): Promise<NeighbourResult[]> {
  const vectors = await embedAll(embed, queries);
  return queries.map((query, i) => {
    const vector = vectors[i]!;
    const neighbors = terms
      .flatMap((term) => {
        const stored = embeddings.terms[term.slug];
        return stored ? [{ slug: term.slug, name: term.name, score: cosine(vector, stored.vector), n: casts.get(term.slug) ?? 0 }] : [];
      })
      .sort((a, b) => b.score - a.score || a.slug.localeCompare(b.slug))
      .slice(0, k)
      .map(({ score, ...rest }) => ({ slug: rest.slug, name: rest.name, cosine: round4(score), n: rest.n }));
    return { query: query.name, neighbors };
  });
}

// --- Rank -------------------------------------------------------------------------------------------------

export interface Candidate {
  name: string;
  slug: string | null;
  origin: "new" | "singularity";
  relevance: number;
  n: number;
  vector: number[];
}

/** Gives each pool item its vector and cast count: a dictionary Term uses its stored vector and n, a new item is embedded with n = 0. */
export async function buildCandidates(
  pool: readonly PoolItem[],
  embeddings: Embeddings,
  casts: ReadonlyMap<string, number>,
  embed: Embedder,
): Promise<Candidate[]> {
  for (const item of pool) {
    if (item.slug !== undefined && !embeddings.terms[item.slug]) {
      throw new InputError(`Pool item "${item.name}": unknown slug "${item.slug}" (not a Term of the dictionary)`);
    }
  }
  const fresh = pool.filter((item) => item.slug === undefined);
  const fresher = fresh.length > 0 ? await embedAll(embed, fresh) : [];
  let next = 0;
  return pool.map((item) => {
    if (item.slug !== undefined) {
      return { name: item.name, slug: item.slug, origin: "singularity", relevance: item.relevance, n: casts.get(item.slug) ?? 0, vector: embeddings.terms[item.slug]!.vector };
    }
    return { name: item.name, slug: null, origin: "new", relevance: item.relevance, n: 0, vector: fresher[next++]! };
  });
}

/** The exploration bonus c·√(ln(N+1)/(1+n)): large for Terms few Spells have cast, shrinking as casts accumulate. */
export function bonus(c: number, N: number, n: number): number {
  return c * Math.sqrt(Math.log(N + 1) / (1 + n));
}

export interface RankedItem {
  name: string;
  slug: string | null;
  origin: "new" | "singularity";
  relevance: number;
  n: number;
  bonus: number;
  score: number;
  /** λ·score − (1−λ)·maxCosineToPrevious; for the first pick, just its score. */
  mmr: number;
  maxCosineToPrevious: number | null;
}

export interface RankResult {
  c: number;
  lambda: number;
  N: number;
  ranked: RankedItem[];
  nearDuplicates: { a: string; b: string; cosine: number }[];
}

export interface RankOptions {
  c: number;
  lambda: number;
  N: number;
  /** How many to pick; default all. */
  size?: number;
}

/**
 * Greedy maximal marginal relevance over scored candidates: the first pick is the highest score, each next pick
 * maximises λ·score − (1−λ)·(max cosine to the picks so far). Ties keep the input order.
 */
export function rankCandidates(candidates: readonly Candidate[], { c, lambda, N, size }: RankOptions): RankResult {
  const scored = candidates.map((candidate) => {
    const b = bonus(c, N, candidate.n);
    return { candidate, bonus: b, score: candidate.relevance + b };
  });
  const limit = Math.min(size ?? scored.length, scored.length);
  const remaining = [...scored];
  const picked: { item: (typeof scored)[number]; entry: RankedItem }[] = [];

  while (picked.length < limit) {
    let best = -1;
    let bestValue = -Infinity;
    let bestMax: number | null = null;
    remaining.forEach((item, i) => {
      const maxCos = picked.length === 0 ? null : Math.max(...picked.map((p) => cosine(item.candidate.vector, p.item.candidate.vector)));
      const value = maxCos === null ? item.score : lambda * item.score - (1 - lambda) * maxCos;
      if (value > bestValue) {
        best = i;
        bestValue = value;
        bestMax = maxCos;
      }
    });
    const [item] = remaining.splice(best, 1);
    const { candidate } = item!;
    picked.push({
      item: item!,
      entry: {
        name: candidate.name,
        slug: candidate.slug,
        origin: candidate.origin,
        relevance: round4(candidate.relevance),
        n: candidate.n,
        bonus: round4(item!.bonus),
        score: round4(item!.score),
        mmr: round4(bestValue),
        maxCosineToPrevious: bestMax === null ? null : round4(bestMax),
      },
    });
  }

  return { c, lambda, N, ranked: picked.map((p) => p.entry), nearDuplicates: nearDuplicates(picked.map((p) => ({ name: p.item.candidate.name, vector: p.item.candidate.vector }))) };
}

/** Pairs among `items` whose cosine is above 0.9, most similar first. */
export function nearDuplicates(
  items: readonly { name: string; vector: readonly number[] }[],
  threshold = NEAR_DUPLICATE_COSINE,
): { a: string; b: string; cosine: number }[] {
  const pairs: { a: string; b: string; cosine: number }[] = [];
  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      const value = cosine(items[i]!.vector, items[j]!.vector);
      if (value > threshold) pairs.push({ a: items[i]!.name, b: items[j]!.name, cosine: round4(value) });
    }
  }
  return pairs.sort((x, y) => y.cosine - x.cosine);
}

// --- Concentration ----------------------------------------------------------------------------------------

export interface ConcentrationResult {
  spells: number;
  casts: number;
  /** Distinct Terms cast at least once. */
  terms: number;
  top10Share: number;
  flagged: boolean;
  top: { slug: string; casts: number }[];
}

export const CONCENTRATION_FLAG = 0.5;

/** Share of all casts that the most-cast 10% of the dictionary's Terms (rounded up; ties by slug) account for. */
export function concentration(spells: readonly Pick<Spell, "terms">[], termCount: number): ConcentrationResult {
  const counts = castCounts(spells);
  const casts = [...counts.values()].reduce((sum, n) => sum + n, 0);
  const take = Math.ceil(0.1 * termCount);
  const top = [...counts]
    .map(([slug, n]) => ({ slug, casts: n }))
    .sort((a, b) => b.casts - a.casts || a.slug.localeCompare(b.slug))
    .slice(0, take);
  const share = casts === 0 ? 0 : top.reduce((sum, t) => sum + t.casts, 0) / casts;
  return { spells: spells.length, casts, terms: counts.size, top10Share: round4(share), flagged: share > CONCENTRATION_FLAG, top };
}
