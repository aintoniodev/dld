import { describe, expect, it } from "vitest";
import { EMBEDDING_MODEL, type Embeddings } from "../src/content/embeddings.ts";
import {
  InputError,
  bonus,
  buildCandidates,
  castCounts,
  concentration,
  findNeighbours,
  nearDuplicates,
  parsePool,
  parseQueries,
  queryText,
  rankCandidates,
  type Candidate,
  type Embedder,
} from "../src/content/spell-tools.ts";

const candidate = (name: string, relevance: number, vector: number[], n = 0, slug: string | null = null): Candidate => ({
  name,
  slug,
  origin: slug ? "singularity" : "new",
  relevance,
  n,
  vector,
});

const embeddings: Embeddings = {
  model: EMBEDDING_MODEL,
  dims: 2,
  terms: { a: { hash: "", vector: [1, 0] }, b: { hash: "", vector: [0.8, 0.6] }, c: { hash: "", vector: [0, 1] } },
};
const terms = [
  { slug: "a", name: "Alpha" },
  { slug: "b", name: "Beta" },
  { slug: "c", name: "Gamma" },
];
const spells = [{ terms: ["a", "b"] }, { terms: ["a", "c"] }, { terms: ["a", "b", "c"] }];
/** A fake model: a text with the word x is along the first axis, anything else along the second. */
const embed: Embedder = async (texts) => texts.map((t) => (/\bx\b/.test(t) ? [1, 0] : [0, 1]));

describe("casts", () => {
  it("counts the Spells that cast each Term and ignores alsoConsidered", () => {
    const withConsidered = { terms: ["a", "b"], alsoConsidered: ["c"] };
    const counts = castCounts([withConsidered, { terms: ["a", "a"] }]);
    expect(Object.fromEntries(counts)).toEqual({ a: 2, b: 1 });
  });
});

describe("neighbours", () => {
  it("returns the nearest Terms by cosine with their names, cast counts and 4-decimal cosines", async () => {
    const [result] = await findNeighbours([{ name: "Query", definition: "x" }], embeddings, terms, castCounts(spells), embed, 2);
    expect(result!.query).toBe("Query");
    expect(result!.neighbors).toEqual([
      { slug: "a", name: "Alpha", cosine: 1, n: 3 },
      { slug: "b", name: "Beta", cosine: 0.8, n: 2 },
    ]);
  });

  it("embeds name and definition together, one result per query, and finds each query's own nearest", async () => {
    const seen: string[] = [];
    const spy: Embedder = async (texts) => (seen.push(...texts), embed(texts));
    const results = await findNeighbours(
      [{ name: "Q1", definition: "x here" }, { name: "Q2", definition: "other" }],
      embeddings,
      terms,
      new Map(),
      spy,
      1,
    );
    expect(seen).toEqual([queryText({ name: "Q1", definition: "x here" }), "Q2. other"]);
    expect(seen[0]).toBe("Q1. x here");
    expect(results.map((r) => r.neighbors[0]!.slug)).toEqual(["a", "c"]);
    expect(results[1]!.neighbors[0]!.n).toBe(0);
  });
});

describe("the exploration bonus", () => {
  it("is c·√(ln(N+1)/(1+n)) on known numbers", () => {
    expect(bonus(1, 0, 0)).toBe(0);
    expect(bonus(2, Math.E ** 2 - 1, 0)).toBeCloseTo(2 * Math.SQRT2, 10);
    expect(bonus(Math.SQRT2, 9, 0)).toBeCloseTo(Math.SQRT2 * Math.sqrt(Math.log(10)), 10);
  });

  it("is smaller for a Term cast twice than for one never cast", () => {
    const n0 = bonus(1, 8, 0);
    const n2 = bonus(1, 8, 2);
    expect(n0).toBeCloseTo(Math.sqrt(Math.log(9)), 10);
    expect(n2).toBeCloseTo(Math.sqrt(Math.log(9) / 3), 10);
    expect(n0 / n2).toBeCloseTo(Math.sqrt(3), 10);
  });

  it("is reported with the score in the ranking", () => {
    const [only] = rankCandidates([candidate("x", 0.5, [1, 0], 2, "a")], { c: 1, lambda: 0.7, N: 8 }).ranked;
    expect(only).toMatchObject({ bonus: 0.8558, score: 1.3558, n: 2, origin: "singularity", maxCosineToPrevious: null });
  });
});

describe("ranking", () => {
  const pool = [
    candidate("low", 0.2, [1, 0]),
    candidate("high", 0.9, [0, 1]),
    candidate("mid", 0.5, [0.6, 0.8]),
  ];

  it("with c = 0 and lambda = 1, orders by relevance alone", () => {
    const { ranked } = rankCandidates(pool, { c: 0, lambda: 1, N: 50 });
    expect(ranked.map((r) => r.name)).toEqual(["high", "mid", "low"]);
  });

  it("lets the bonus lift a Term nobody has cast above a more relevant one cast often", () => {
    const { ranked } = rankCandidates([candidate("popular", 0.8, [1, 0], 20, "a"), candidate("fresh", 0.6, [0, 1])], { c: Math.SQRT2, lambda: 1, N: 20 });
    expect(ranked.map((r) => r.name)).toEqual(["fresh", "popular"]);
  });

  it("with lambda below 1, skips a near-duplicate of the first pick", () => {
    const duplicate = [candidate("first", 0.9, [1, 0]), candidate("twin", 0.85, [0.999, 0.0447]), candidate("other", 0.6, [0, 1])];
    expect(rankCandidates(duplicate, { c: 0, lambda: 1, N: 0 }).ranked.map((r) => r.name)).toEqual(["first", "twin", "other"]);
    const { ranked } = rankCandidates(duplicate, { c: 0, lambda: 0.7, N: 0 });
    expect(ranked.map((r) => r.name)).toEqual(["first", "other", "twin"]);
    expect(ranked[0]!.maxCosineToPrevious).toBeNull();
    expect(ranked[1]!.maxCosineToPrevious).toBe(0);
    expect(ranked[1]!.mmr).toBeCloseTo(0.7 * 0.6, 4);
    expect(ranked[2]!.maxCosineToPrevious).toBeGreaterThan(0.9);
  });

  it("stops at size", () => {
    expect(rankCandidates(pool, { c: 0, lambda: 1, N: 0, size: 2 }).ranked.map((r) => r.name)).toEqual(["high", "mid"]);
    expect(rankCandidates(pool, { c: 0, lambda: 1, N: 0, size: 10 }).ranked).toHaveLength(3);
  });

  it("lists pairs in the selection with cosine above 0.9", () => {
    const items = [candidate("a", 1, [1, 0]), candidate("b", 1, [0.99, 0.14]), candidate("c", 1, [0, 1])];
    const result = rankCandidates(items, { c: 0, lambda: 1, N: 0 });
    expect(result.nearDuplicates).toEqual([{ a: "a", b: "b", cosine: expect.closeTo(0.9903, 3) }]);
    expect(rankCandidates(items, { c: 0, lambda: 1, N: 0, size: 1 }).nearDuplicates).toEqual([]);
    expect(nearDuplicates([{ name: "p", vector: [1, 0] }, { name: "q", vector: [0.9, Math.sqrt(0.19)] }]).length).toBe(0);
  });
});

describe("building the pool", () => {
  it("uses the stored vector and cast count for a slug, and embeds new items with n = 0", async () => {
    const built = await buildCandidates(
      [{ name: "Alpha", definition: "d", relevance: 0.5, slug: "a" }, { name: "New", definition: "x", relevance: 0.4 }],
      embeddings,
      castCounts(spells),
      embed,
    );
    expect(built).toEqual([
      { name: "Alpha", slug: "a", origin: "singularity", relevance: 0.5, n: 3, vector: [1, 0] },
      { name: "New", slug: null, origin: "new", relevance: 0.4, n: 0, vector: [1, 0] },
    ]);
  });

  it("never calls the embedder when every item has a slug", async () => {
    const fail: Embedder = async () => {
      throw new Error("loaded the model");
    };
    await expect(buildCandidates([{ name: "Alpha", definition: "d", relevance: 1, slug: "a" }], embeddings, new Map(), fail)).resolves.toHaveLength(1);
  });

  it("rejects an unknown slug", async () => {
    await expect(buildCandidates([{ name: "Nope", definition: "d", relevance: 1, slug: "nope" }], embeddings, new Map(), embed)).rejects.toThrow(
      'unknown slug "nope"',
    );
  });
});

describe("concentration", () => {
  const dozen = Array.from({ length: 20 }, (_, i) => `t${String(i).padStart(2, "0")}`);

  it("is the share of casts held by the top 10% of Terms, ceil'd, ties by slug", () => {
    // 20 Terms: top 2. Casts: t00 x3, t01 x2, t02 x1, t03 x1, t04 x1 = 8 casts; top 2 = 5.
    const result = concentration(
      [{ terms: ["t00", "t01"] }, { terms: ["t00", "t01", "t02"] }, { terms: ["t00", "t03", "t04"] }],
      dozen.length,
    );
    expect(result).toEqual({ spells: 3, casts: 8, terms: 5, top10Share: 0.625, flagged: true, top: [{ slug: "t00", casts: 3 }, { slug: "t01", casts: 2 }] });
  });

  it("is not flagged when casts are spread out, and breaks ties by slug", () => {
    const result = concentration([{ terms: ["t05", "t01"] }, { terms: ["t03", "t02"] }, { terms: ["t04", "t00"] }], dozen.length);
    expect(result.top).toEqual([{ slug: "t00", casts: 1 }, { slug: "t01", casts: 1 }]);
    expect(result.top10Share).toBe(0.3333);
    expect(result.flagged).toBe(false);
  });

  it("is exactly 0.5 and not flagged at the boundary, and rounds the 10% up", () => {
    expect(concentration([{ terms: ["a", "b"] }, { terms: ["a", "c"] }], 10).flagged).toBe(false);
    expect(concentration([{ terms: ["a", "b"] }, { terms: ["a", "c"] }], 10).top10Share).toBe(0.5);
    expect(concentration([{ terms: ["a", "b"] }], 11).top).toHaveLength(2);
  });

  it("is 0 with no casts", () => {
    expect(concentration([], 20)).toEqual({ spells: 0, casts: 0, terms: 0, top10Share: 0, flagged: false, top: [] });
  });
});

describe("input validation", () => {
  const item = { name: "N", definition: "D", relevance: 0.5 };

  it("rejects an empty or malformed query file", () => {
    expect(() => parseQueries([])).toThrow(InputError);
    expect(() => parseQueries({})).toThrow("non-empty JSON array");
    expect(() => parseQueries([{ name: "N" }])).toThrow('Query 1: "definition" must be a non-empty string');
    expect(parseQueries([{ name: " N ", definition: "D" }])).toEqual([{ name: "N", definition: "D" }]);
  });

  it("rejects an empty pool", () => {
    expect(() => parsePool([])).toThrow("non-empty JSON array");
  });

  it("rejects a relevance outside [0, 1] or not a number", () => {
    expect(() => parsePool([{ ...item, relevance: 1.2 }])).toThrow('"relevance" must be a number between 0 and 1, not 1.2');
    expect(() => parsePool([{ ...item, relevance: -0.1 }])).toThrow("between 0 and 1");
    expect(() => parsePool([{ ...item, relevance: "0.5" }])).toThrow("between 0 and 1");
    expect(() => parsePool([{ name: "N", definition: "D" }])).toThrow("between 0 and 1");
    expect(parsePool([{ ...item, relevance: 0 }, { ...item, name: "M", relevance: 1 }])).toHaveLength(2);
  });

  it("rejects a missing name, a bad slug and a repeated slug", () => {
    expect(() => parsePool([{ definition: "D", relevance: 1 }])).toThrow('"name" must be a non-empty string');
    expect(() => parsePool([{ ...item, slug: 3 }])).toThrow('"slug" must be a non-empty string');
    expect(() => parsePool([{ ...item, slug: "a" }, { ...item, name: "M", slug: "a" }])).toThrow('slug "a" appears twice');
  });
});
