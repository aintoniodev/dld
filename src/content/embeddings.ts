// Embeddings of the Terms, computed offline by `pnpm embed` and committed as `content/embeddings.json`.
// They only ever *suggest* Connections for the Editor to review and list similar Terms in the agent export;
// they never create a Connection (ADR 0003, ADR 0007). Everything here is pure: no model is loaded, so
// `pnpm validate` and the site build can read the file without a network or a GPU.
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { replaceTermLinks } from "./links.ts";
import type { Dictionary, Spell, Term, ValidationError } from "./index.ts";
import type { Lang } from "./langs.ts";

/** The sentence-embedding model `pnpm embed` runs: 33M parameters, 384 dimensions, 34 MB quantized. */
export const EMBEDDING_MODEL = "Xenova/bge-small-en-v1.5";
/** The multilingual paraphrase model of the vague-word index: 384 dimensions, mean pooling, about 113 MB quantized. */
export const VAGUE_EMBEDDING_MODEL = "Xenova/paraphrase-multilingual-MiniLM-L12-v2";
export const EMBEDDINGS_FILE = "embeddings.json";
const DECIMALS = 4;

export interface TermEmbedding {
  /** sha256 of the text that was embedded; a different hash means the Term changed since. */
  hash: string;
  vector: number[];
}

/** One vague phrase embedded alone: a Term's `replaces` entry (with its language) or a Spell's `vague` entry. */
export interface VaguePhrase {
  text: string;
  source: "term" | "spell";
  /** The Term's or the Spell's slug. */
  slug: string;
  /** Only for source `term`: the language of the `replaces` list the phrase came from. */
  lang?: Lang;
  /** sha256 of `text`; a different hash means the phrase changed since. */
  hash: string;
  vector: number[];
}

export interface VagueIndex {
  model: string;
  dims: number;
  phrases: VaguePhrase[];
}

export interface Embeddings {
  model: string;
  dims: number;
  terms: Record<string, TermEmbedding>;
  /** The phrase index for `pnpm vague`; absent until `pnpm embed` has computed it. */
  vague?: VagueIndex;
}

export interface Neighbour {
  slug: string;
  score: number;
}

/** Markdown prose as plain text: Term links keep their label (or the Term's name), emphasis marks are dropped. */
function plain(markdown: string, nameOf: (slug: string) => string): string {
  return replaceTermLinks(markdown, ({ slug, text }) => text?.trim() || nameOf(slug))
    .replace(/[*_`]/g, "")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

/** What is embedded for a Term: its name, short definition, plain English definition and English Check. */
export function embeddingText(term: Term, termsBySlug: ReadonlyMap<string, Term>): string {
  const nameOf = (slug: string) => termsBySlug.get(slug)?.name ?? slug;
  const { short, definition, check } = term.content.en;
  return [term.name, short, plain(definition, nameOf), check ? plain(check, nameOf) : ""]
    .filter(Boolean)
    .join("\n");
}

export function embeddingHash(text: string): string {
  return createHash("sha256").update(text).digest("hex");
}

/** The text and its hash for every Term of the Dictionary, by slug. */
export function embeddingInputs(dictionary: Pick<Dictionary, "terms">): Map<string, { text: string; hash: string }> {
  const termsBySlug = new Map(dictionary.terms.map((term) => [term.slug, term]));
  return new Map(
    dictionary.terms.map((term) => {
      const text = embeddingText(term, termsBySlug);
      return [term.slug, { text, hash: embeddingHash(text) }];
    }),
  );
}

export function roundVector(vector: readonly number[]): number[] {
  const factor = 10 ** DECIMALS;
  return vector.map((x) => Math.round(x * factor) / factor);
}

/** Reads `<dir>/embeddings.json`; undefined when there is no such file. */
export async function readEmbeddings(dir: string): Promise<Embeddings | undefined> {
  let text: string;
  try {
    text = await readFile(join(dir, EMBEDDINGS_FILE), "utf8");
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return undefined;
    throw e;
  }
  const parsed = JSON.parse(text) as Embeddings;
  if (typeof parsed !== "object" || parsed === null || typeof parsed.terms !== "object") {
    throw new Error(`${EMBEDDINGS_FILE} is not an embeddings file; run pnpm embed`);
  }
  return parsed;
}

/** Stable text for the file: one Term per line, so a change shows as a small diff. */
export function serializeEmbeddings(embeddings: Embeddings): string {
  const slugs = Object.keys(embeddings.terms).sort();
  const lines = slugs.map((slug) => `    ${JSON.stringify(slug)}: ${JSON.stringify(embeddings.terms[slug])}`);
  const terms = `{\n  "model": ${JSON.stringify(embeddings.model)},\n  "dims": ${embeddings.dims},\n  "terms": {\n${lines.join(",\n")}\n  }`;
  return `${terms}${embeddings.vague ? `,\n  "vague": ${serializeVague(embeddings.vague)}` : ""}\n}\n`;
}

/** The phrase index with one phrase per line, in the order given (`vagueInputs` order, so diffs stay small). */
function serializeVague(vague: VagueIndex): string {
  const lines = vague.phrases.map((phrase) => `      ${JSON.stringify(phrase)}`);
  return `{\n    "model": ${JSON.stringify(vague.model)},\n    "dims": ${vague.dims},\n    "phrases": [\n${lines.join(",\n")}\n    ]\n  }`;
}

const RUN_EMBED = "run pnpm embed";

/**
 * The problems with `embeddings` for this Dictionary: a Term with no vector, a vector made from older text
 * (hash differs), a vector for a Term that no longer exists, or a different model. Compares hashes only.
 */
export function checkEmbeddings(dictionary: Pick<Dictionary, "terms">, embeddings: Embeddings | undefined): ValidationError[] {
  const errors: ValidationError[] = [];
  const file = EMBEDDINGS_FILE;
  if (embeddings === undefined) {
    return [{ file, message: `Missing ${EMBEDDINGS_FILE}: ${RUN_EMBED}` }];
  }
  if (embeddings.model !== EMBEDDING_MODEL) {
    errors.push({ file, message: `Embeddings were made with "${embeddings.model}", not "${EMBEDDING_MODEL}": ${RUN_EMBED} --all` });
  }
  const inputs = embeddingInputs(dictionary);
  for (const [slug, { hash }] of inputs) {
    const entry = embeddings.terms[slug];
    if (!entry) {
      errors.push({ file, message: `Term "${slug}" has no embedding: ${RUN_EMBED}` });
    } else if (entry.hash !== hash) {
      errors.push({ file, message: `Embedding of Term "${slug}" is stale (its text changed): ${RUN_EMBED}` });
    } else if (entry.vector.length !== embeddings.dims) {
      errors.push({ file, message: `Embedding of Term "${slug}" has ${entry.vector.length} numbers, not ${embeddings.dims}: ${RUN_EMBED} --all` });
    }
  }
  for (const slug of Object.keys(embeddings.terms)) {
    if (!inputs.has(slug)) errors.push({ file, message: `Embedding for unknown Term "${slug}": ${RUN_EMBED}` });
  }
  return errors;
}

// --- Vague phrases ----------------------------------------------------------------------------------------

export interface VagueInput {
  text: string;
  source: "term" | "spell";
  slug: string;
  lang?: Lang;
  hash: string;
}

/** Identifies a phrase across runs: where it came from and what it says. */
export function vagueKey(phrase: Pick<VaguePhrase, "source" | "slug" | "lang" | "text">): string {
  return JSON.stringify([phrase.source, phrase.slug, phrase.lang ?? null, phrase.text]);
}

/**
 * Every vague phrase of the Dictionary, in a stable order: each Term's `replaces` in en then es (Terms in dictionary
 * order), then each Spell's `vague`. Blank phrases are skipped and a phrase repeated in one list is kept once.
 */
export function vagueInputs(dictionary: Pick<Dictionary, "terms"> & { spells?: readonly Pick<Spell, "slug" | "vague">[] }): VagueInput[] {
  const seen = new Set<string>();
  const inputs: VagueInput[] = [];
  const add = (source: "term" | "spell", slug: string, lang: Lang | undefined, raw: string) => {
    const text = raw.trim();
    if (text === "") return;
    const input: VagueInput = { text, source, slug, ...(lang ? { lang } : {}), hash: embeddingHash(text) };
    const key = vagueKey(input);
    if (seen.has(key)) return;
    seen.add(key);
    inputs.push(input);
  };
  for (const term of dictionary.terms) {
    for (const lang of ["en", "es"] as const) for (const phrase of term.content[lang].replaces) add("term", term.slug, lang, phrase);
  }
  for (const spell of dictionary.spells ?? []) for (const phrase of spell.vague) add("spell", spell.slug, undefined, phrase);
  return inputs;
}

/**
 * The problems with the phrase index: missing, a phrase with no vector, a vector whose phrase changed or is gone,
 * a different model, wrong dimensions. Compares hashes only, so no model is loaded.
 */
export function checkVague(
  dictionary: Pick<Dictionary, "terms"> & { spells?: readonly Pick<Spell, "slug" | "vague">[] },
  embeddings: Embeddings | undefined,
): ValidationError[] {
  const file = EMBEDDINGS_FILE;
  const vague = embeddings?.vague;
  if (!vague) return embeddings === undefined ? [] : [{ file, message: `Missing the "vague" phrase index in ${EMBEDDINGS_FILE}: ${RUN_EMBED}` }];
  const errors: ValidationError[] = [];
  if (vague.model !== VAGUE_EMBEDDING_MODEL) {
    errors.push({ file, message: `Vague phrases were embedded with "${vague.model}", not "${VAGUE_EMBEDDING_MODEL}": ${RUN_EMBED} --all` });
  }
  const label = (p: Pick<VaguePhrase, "text" | "source" | "slug" | "lang">) =>
    `phrase "${p.text}" of ${p.source === "term" ? `Term "${p.slug}" (${p.lang})` : `Spell "${p.slug}"`}`;
  const expected = new Map(vagueInputs(dictionary).map((input) => [vagueKey(input), input]));
  const stored = new Map(vague.phrases.map((phrase) => [vagueKey(phrase), phrase]));
  for (const [key, input] of expected) {
    const entry = stored.get(key);
    if (!entry) errors.push({ file, message: `The ${label(input)} has no vector: ${RUN_EMBED}` });
    else if (entry.hash !== input.hash) errors.push({ file, message: `Vector of the ${label(input)} is stale (its text changed): ${RUN_EMBED}` });
    else if (entry.vector.length !== vague.dims) {
      errors.push({ file, message: `Vector of the ${label(input)} has ${entry.vector.length} numbers, not ${vague.dims}: ${RUN_EMBED} --all` });
    }
  }
  for (const [key, entry] of stored) {
    if (!expected.has(key)) errors.push({ file, message: `Vector of the ${label(entry)} is stale (the phrase was removed or changed): ${RUN_EMBED}` });
  }
  return errors;
}

export function cosine(a: readonly number[], b: readonly number[]): number {
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i]! * b[i]!;
    na += a[i]! * a[i]!;
    nb += b[i]! * b[i]!;
  }
  return na === 0 || nb === 0 ? 0 : dot / Math.sqrt(na * nb);
}

/** The `k` Terms most similar to `slug` by cosine similarity, best first; ties break by slug. Empty if `slug` has no vector. */
export function topNeighbours(embeddings: Embeddings, slug: string, k: number): Neighbour[] {
  const mine = embeddings.terms[slug];
  if (!mine) return [];
  return Object.entries(embeddings.terms)
    .filter(([other]) => other !== slug)
    .map(([other, { vector }]) => ({ slug: other, score: cosine(mine.vector, vector) }))
    .sort((a, b) => b.score - a.score || a.slug.localeCompare(b.slug))
    .slice(0, k);
}

/** Term pairs by similarity, best first, leaving out pairs that already share a Connection. */
export function suggestPairs(
  embeddings: Embeddings,
  connections: readonly { source: string; target: string }[],
  limit: number,
): { a: string; b: string; score: number }[] {
  const connected = new Set(connections.flatMap(({ source, target }) => [`${source} ${target}`, `${target} ${source}`]));
  const slugs = Object.keys(embeddings.terms).sort();
  const pairs: { a: string; b: string; score: number }[] = [];
  for (let i = 0; i < slugs.length; i++) {
    for (let j = i + 1; j < slugs.length; j++) {
      const [a, b] = [slugs[i]!, slugs[j]!];
      if (connected.has(`${a} ${b}`)) continue;
      pairs.push({ a, b, score: cosine(embeddings.terms[a]!.vector, embeddings.terms[b]!.vector) });
    }
  }
  return pairs.sort((x, y) => y.score - x.score || x.a.localeCompare(y.a) || x.b.localeCompare(y.b)).slice(0, limit);
}
