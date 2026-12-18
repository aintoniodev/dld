import { describe, expect, it } from "vitest";
import {
  EMBEDDING_MODEL,
  checkEmbeddings,
  cosine,
  embeddingInputs,
  embeddingText,
  roundVector,
  serializeEmbeddings,
  suggestPairs,
  topNeighbours,
  type Embeddings,
} from "../src/content/embeddings.ts";
import type { Dictionary, Term, TermContent } from "../src/content/index.ts";

const content = (short: string, definition: string, check?: string): TermContent => ({
  short,
  definition,
  intuition: "i",
  heardInTheWild: "h",
  check,
  avoid: undefined,
  replaces: [],
});
const term = (slug: string, name: string, definition: string, check?: string): Term => ({
  slug,
  name,
  section: "s",
  papers: [],
  sources: [],
  formula: undefined,
  connectsTo: [],
  spells: [],
  content: { en: content(`Short ${name}.`, definition, check), es: content("Corto", "Def") },
});
const terms = [
  term("a", "Alpha", "Alpha builds on [[b|beta]] and [[c]], with **bold** text.", "Plot it."),
  term("b", "Beta", "Beta."),
  term("c", "Gamma", "Gamma."),
];
const dictionary = { terms } as Pick<Dictionary, "terms">;

function fresh(): Embeddings {
  const inputs = embeddingInputs(dictionary);
  const vectors: Record<string, number[]> = { a: [1, 0], b: [0.9, 0.1], c: [0, 1] };
  return {
    model: EMBEDDING_MODEL,
    dims: 2,
    terms: Object.fromEntries([...inputs].map(([slug, { hash }]) => [slug, { hash, vector: vectors[slug]! }])),
  };
}

describe("the text that is embedded", () => {
  it("is the name, short definition, plain English definition and English Check", () => {
    const text = embeddingText(terms[0]!, new Map(terms.map((t) => [t.slug, t])));
    expect(text).toBe("Alpha\nShort Alpha.\nAlpha builds on beta and Gamma, with bold text.\nPlot it.");
  });

  it("leaves out a missing Check and ignores Spanish", () => {
    const text = embeddingText(terms[1]!, new Map(terms.map((t) => [t.slug, t])));
    expect(text).toBe("Beta\nShort Beta.\nBeta.");
  });

  it("has a sha256 hash that changes with the text", () => {
    const a = embeddingInputs(dictionary).get("a")!;
    expect(a.hash).toMatch(/^[0-9a-f]{64}$/);
    const changed = embeddingInputs({ terms: [term("a", "Alpha", "Different."), ...terms.slice(1)] }).get("a")!;
    expect(changed.hash).not.toBe(a.hash);
  });
});

describe("checking embeddings by hash alone", () => {
  it("passes when every Term has an up-to-date vector", () => {
    expect(checkEmbeddings(dictionary, fresh())).toEqual([]);
  });

  it("tells the Editor to run pnpm embed when there is no file", () => {
    expect(checkEmbeddings(dictionary, undefined)).toEqual([
      { file: "embeddings.json", message: "Missing embeddings.json: run pnpm embed" },
    ]);
  });

  it("reports a Term with no vector", () => {
    const embeddings = fresh();
    delete embeddings.terms["b"];
    expect(checkEmbeddings(dictionary, embeddings)).toEqual([
      { file: "embeddings.json", message: 'Term "b" has no embedding: run pnpm embed' },
    ]);
  });

  it("reports a vector whose hash is stale because the Term's text changed", () => {
    const edited = { terms: [terms[0]!, term("b", "Beta", "Beta, rewritten."), terms[2]!] };
    expect(checkEmbeddings(edited, fresh())).toEqual([
      { file: "embeddings.json", message: 'Embedding of Term "b" is stale (its text changed): run pnpm embed' },
    ]);
  });

  it("reports a stale vector when the English Check changes, but not when only Spanish does", () => {
    const checked = { terms: [term("a", "Alpha", terms[0]!.content.en.definition, "Plot it twice."), terms[1]!, terms[2]!] };
    expect(checkEmbeddings(checked, fresh()).map((e) => e.message)).toEqual([
      'Embedding of Term "a" is stale (its text changed): run pnpm embed',
    ]);
    const spanish = { terms: [{ ...terms[0]!, content: { ...terms[0]!.content, es: content("Otro", "Otra") } }, terms[1]!, terms[2]!] };
    expect(checkEmbeddings(spanish, fresh())).toEqual([]);
  });

  it("reports a vector for a Term that no longer exists, another model and a wrong size", () => {
    const embeddings = fresh();
    embeddings.terms["gone"] = { hash: "x", vector: [1, 0] };
    embeddings.model = "other/model";
    embeddings.terms["c"]!.vector = [1, 0, 0];
    expect(checkEmbeddings(dictionary, embeddings).map((e) => e.message)).toEqual([
      `Embeddings were made with "other/model", not "${EMBEDDING_MODEL}": run pnpm embed --all`,
      'Embedding of Term "c" has 3 numbers, not 2: run pnpm embed --all',
      'Embedding for unknown Term "gone": run pnpm embed',
    ]);
  });
});

describe("nearest neighbours", () => {
  it("ranks the other Terms by cosine similarity, best first, and never includes the Term itself", () => {
    const [first, second] = topNeighbours(fresh(), "a", 5);
    expect(first!.slug).toBe("b");
    expect(first!.score).toBeCloseTo(0.9939, 3);
    expect(second).toEqual({ slug: "c", score: 0 });
    expect(topNeighbours(fresh(), "a", 5).map((n) => n.slug)).not.toContain("a");
  });

  it("returns at most k, and nothing for a Term without a vector", () => {
    expect(topNeighbours(fresh(), "a", 1)).toHaveLength(1);
    expect(topNeighbours(fresh(), "nope", 3)).toEqual([]);
  });

  it("breaks ties by slug, so the order is stable", () => {
    const embeddings: Embeddings = { model: "m", dims: 1, terms: { a: { hash: "", vector: [1] }, z: { hash: "", vector: [1] }, m: { hash: "", vector: [1] } } };
    expect(topNeighbours(embeddings, "a", 5).map((n) => n.slug)).toEqual(["m", "z"]);
  });

  it("measures the angle, not the length", () => {
    expect(cosine([2, 0], [5, 0])).toBe(1);
    expect(cosine([1, 0], [0, 1])).toBe(0);
    expect(cosine([0, 0], [1, 1])).toBe(0);
  });
});

describe("suggested Connections", () => {
  it("lists the most similar pairs, leaving out Terms that are already connected", () => {
    const embeddings = fresh();
    expect(suggestPairs(embeddings, [], 10).map((p) => `${p.a} ${p.b}`)).toEqual(["a b", "b c", "a c"]);
    expect(suggestPairs(embeddings, [{ source: "a", target: "b" }], 10).map((p) => `${p.a} ${p.b}`)).toEqual(["b c", "a c"]);
    expect(suggestPairs(embeddings, [], 1)).toHaveLength(1);
  });
});

describe("the embeddings file", () => {
  it("rounds vectors to 4 decimals", () => {
    expect(roundVector([0.123456, -0.00004, 1])).toEqual([0.1235, -0, 1]);
  });

  it("is serialised one Term per line, sorted by slug, and reads back the same", () => {
    const text = serializeEmbeddings(fresh());
    expect(text.split("\n").filter((line) => line.startsWith('    "'))).toHaveLength(3);
    expect(text.indexOf('"a"')).toBeLessThan(text.indexOf('"b"'));
    expect(JSON.parse(text)).toEqual(fresh());
  });
});
