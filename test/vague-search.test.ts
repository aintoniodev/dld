import { describe, expect, it } from "vitest";
import {
  EMBEDDING_MODEL,
  VAGUE_EMBEDDING_MODEL,
  checkVague,
  embeddingHash,
  serializeEmbeddings,
  vagueInputs,
  type Embeddings,
  type VagueIndex,
  type VaguePhrase,
} from "../src/content/embeddings.ts";
import type { Dictionary, Term, TermContent } from "../src/content/index.ts";
import { InputError, type Embedder } from "../src/content/spell-tools.ts";
import { lexicalScore, normalize, parseVagueQueries, reciprocalRankFusion, searchVague } from "../src/content/vague-search.ts";

const content = (replaces: string[]): TermContent => ({ short: "s", definition: "d", intuition: "i", heardInTheWild: "h", check: undefined, avoid: undefined, replaces });
const term = (slug: string, name: string, en: string[], es: string[]): Term => ({
  slug,
  name,
  section: "s",
  papers: [],
  sources: [],
  formula: undefined,
  connectsTo: [],
  spells: [],
  content: { en: content(en), es: content(es) },
});

const terms = [
  term("polish", "Polish", ["feels unfinished"], ["muy sobrio", "sin gracia"]),
  term("juice", "Juice", [], ["se siente muerto"]),
  term("underfitting", "Underfitting", ["the model doesn't learn"], []),
  term("softmax", "Softmax", ["make the scores add up"], []),
];
const spells = [{ slug: "make-it-alive", name: "Make it alive", vague: ["la pantalla esta apagada"], terms: ["juice", "polish"] }];
const dictionary = { terms, spells } as Pick<Dictionary, "terms"> & { spells: typeof spells };

/** A made-up meaning for each phrase, on three axes: lifeless / learning / probability. */
const MEANING: Record<string, number[]> = {
  "feels unfinished": [0.6, 0, 0],
  "muy sobrio": [0.9, 0.1, 0],
  "sin gracia": [0.8, 0, 0.1],
  "se siente muerto": [1, 0, 0],
  "the model doesn't learn": [0, 1, 0],
  "make the scores add up": [0, 0, 1],
  "la pantalla esta apagada": [0.95, 0, 0],
  // queries
  "this screen is lifeless": [1, 0.05, 0],
  "se ve cruda": [0.5, 0.5, 0],
  "loss is flat": [0, 1, 0.05],
};
const unit = (v: number[]) => {
  const n = Math.hypot(...v) || 1;
  return v.map((x) => x / n);
};
const embed: Embedder = async (texts) => texts.map((t) => unit(MEANING[t] ?? [0, 0, 0]));

function index(): VagueIndex {
  return {
    model: VAGUE_EMBEDDING_MODEL,
    dims: 3,
    phrases: vagueInputs(dictionary).map((input) => ({ ...input, vector: unit(MEANING[input.text]!) })),
  };
}
const infos = terms.map(({ slug, name }) => ({ slug, name }));
const run = (queries: string[], k = 8) => searchVague(queries, index(), infos, spells, embed, k);

describe("normalisation", () => {
  it("folds case, accents and punctuation", () => {
    expect(normalize("¿Más CRUDO, señor?")).toBe("mas crudo senor");
    expect(normalize("La pantalla se ve CRUDA.")).toBe("la pantalla se ve cruda");
    expect(normalize("the model doesn't learn")).toBe("the model doesnt learn");
    expect(normalize("  ...  ")).toBe("");
  });
});

describe("lexical score", () => {
  it("is 1 for an exact match after normalising", () => {
    expect(lexicalScore("Sin   gracia!", "sin gracia")).toBe(1);
    expect(lexicalScore("Más crudo", "mas CRUDO")).toBe(1);
  });

  it("is 0.8 when one contains the other, in either direction, on whole words", () => {
    expect(lexicalScore("esto esta muy sobrio hoy", "muy sobrio")).toBe(0.8);
    expect(lexicalScore("sin gracia", "queda sin gracia alguna")).toBe(0.8);
    // Stemming folds plural and gender: "sin gracias" is "sin gracia", "cruda" is "crudo".
    expect(lexicalScore("sin gracias", "sin gracia")).toBe(1);
    expect(lexicalScore("la pantalla se ve cruda", "crudo")).toBe(0.8);
    expect(lexicalScore("le falta vida", "hacen falta mas datos antes")).toBe(0);
  });

  it("is the Jaccard overlap of content words otherwise, ignoring stopwords", () => {
    expect(lexicalScore("pantalla cruda", "pantalla lenta")).toBeCloseTo(1 / 3, 10);
    expect(lexicalScore("la pantalla cruda y lenta", "pantalla de lenta basta")).toBeCloseTo(2 / 4, 10);
    expect(lexicalScore("model that learns", "learns model")).toBe(1);
    expect(lexicalScore("the of a", "the a of")).toBe(0);
    expect(lexicalScore("el de la", "un y o")).toBe(0);
    expect(lexicalScore("???", "sin gracia")).toBe(0);
  });

  it("does not let a phrase made only of stopwords match by containment", () => {
    expect(lexicalScore("es de la", "se ve de la pantalla")).toBe(0);
  });
});

describe("reciprocal rank fusion", () => {
  it("sums 1/(60+rank) over the rankings an item appears in", () => {
    const scores = reciprocalRankFusion([["a", "b", "c"], ["c", "a"]]);
    expect(scores.get("a")).toBeCloseTo(1 / 61 + 1 / 62, 12);
    expect(scores.get("b")).toBeCloseTo(1 / 62, 12);
    expect(scores.get("c")).toBeCloseTo(1 / 63 + 1 / 61, 12);
  });
});

describe("the vague phrases", () => {
  it("lists each Term's replaces in en then es, then each Spell's vague, with a hash of the text", () => {
    const inputs = vagueInputs(dictionary);
    expect(inputs.map((i) => [i.source, i.slug, i.lang, i.text])).toEqual([
      ["term", "polish", "en", "feels unfinished"],
      ["term", "polish", "es", "muy sobrio"],
      ["term", "polish", "es", "sin gracia"],
      ["term", "juice", "es", "se siente muerto"],
      ["term", "underfitting", "en", "the model doesn't learn"],
      ["term", "softmax", "en", "make the scores add up"],
      ["spell", "make-it-alive", undefined, "la pantalla esta apagada"],
    ]);
    expect(inputs[1]!.hash).toBe(embeddingHash("muy sobrio"));
  });

  it("is stale when a phrase has no vector, a phrase changed, a phrase is gone, or the model differs", () => {
    const fresh = (): Embeddings => ({ model: EMBEDDING_MODEL, dims: 0, terms: {}, vague: index() });
    expect(checkVague(dictionary, fresh())).toEqual([]);

    const missing = fresh();
    missing.vague!.phrases = missing.vague!.phrases.filter((p) => p.text !== "muy sobrio");
    expect(checkVague(dictionary, missing).map((e) => e.message)).toEqual(['The phrase "muy sobrio" of Term "polish" (es) has no vector: run pnpm embed']);

    const edited = { terms: [term("polish", "Polish", ["feels unfinished"], ["muy sobrio", "sin chispa"]), ...terms.slice(1)], spells };
    expect(checkVague(edited, fresh()).map((e) => e.message)).toEqual([
      'The phrase "sin chispa" of Term "polish" (es) has no vector: run pnpm embed',
      'Vector of the phrase "sin gracia" of Term "polish" (es) is stale (the phrase was removed or changed): run pnpm embed',
    ]);

    const tampered = fresh();
    tampered.vague!.phrases[0]!.hash = "0".repeat(64);
    expect(checkVague(dictionary, tampered)[0]!.message).toBe('Vector of the phrase "feels unfinished" of Term "polish" (en) is stale (its text changed): run pnpm embed');

    const other = fresh();
    other.vague!.model = "someone/else";
    expect(checkVague(dictionary, other)[0]!.message).toContain("run pnpm embed --all");

    const spellEdited = { terms, spells: [{ ...spells[0]!, vague: ["otra cosa"] }] };
    expect(checkVague(spellEdited, fresh()).map((e) => e.message)).toEqual([
      'The phrase "otra cosa" of Spell "make-it-alive" has no vector: run pnpm embed',
      'Vector of the phrase "la pantalla esta apagada" of Spell "make-it-alive" is stale (the phrase was removed or changed): run pnpm embed',
    ]);
  });

  it("is reported missing when there is a file without the vague key, and not at all when there is no file", () => {
    expect(checkVague(dictionary, { model: EMBEDDING_MODEL, dims: 0, terms: {} })[0]!.message).toBe(
      'Missing the "vague" phrase index in embeddings.json: run pnpm embed',
    );
    expect(checkVague(dictionary, undefined)).toEqual([]);
  });

  it("serialises one phrase per line after the untouched Term index and reads back the same", () => {
    const base: Embeddings = { model: EMBEDDING_MODEL, dims: 2, terms: { a: { hash: "h", vector: [1, 0] } } };
    const without = serializeEmbeddings(base);
    const withVague = serializeEmbeddings({ ...base, vague: index() });
    expect(withVague.startsWith(without.slice(0, without.indexOf("\n  }\n}") + 4))).toBe(true);
    const parsed = JSON.parse(withVague) as Embeddings;
    expect(parsed.vague).toEqual(index());
    expect(withVague.split("\n").filter((l) => l.includes('"source"'))).toHaveLength(7);
  });
});

describe("input", () => {
  it("accepts a non-empty array of strings and trims them", () => {
    expect(parseVagueQueries([" sin gracia ", "cruda"])).toEqual(["sin gracia", "cruda"]);
  });

  it.each([[{}], [[]], ["sin gracia"], [["ok", 3]], [["ok", "  "]]])("rejects %j", (input) => {
    expect(() => parseVagueQueries(input)).toThrow(InputError);
  });
});

describe("searching vague words", () => {
  it("finds a Term by an exact phrase through the lexical ranking, with the phrase that matched", async () => {
    const [result] = (await run(["sin gracia"])).results;
    expect(result!.terms[0]).toMatchObject({ slug: "polish", lexical: { score: 1, phrase: "sin gracia" } });
    expect(result!.terms[0]!.vector).toEqual({ cosine: 1, phrase: "sin gracia" });
  });

  it("lets the vector ranking alone find a paraphrase that shares no word", async () => {
    const { results } = await run(["this screen is lifeless"]);
    const hits = results[0]!.terms;
    expect(hits.every((hit) => hit.lexical === null)).toBe(true);
    expect(hits.slice(0, 2).map((hit) => hit.slug)).toEqual(["juice", "polish"]);
    expect(hits[0]!.vector).toEqual({ cosine: 0.9988, phrase: "se siente muerto" });
    expect(hits[0]!.rrf).toBeGreaterThan(hits[3]!.rrf);
  });

  it("counts a Spell's vague phrase for each of that Spell's Terms, and lists the nearest Spells", async () => {
    const { results } = await run(["la pantalla esta apagada"]);
    const [juice, polish] = results[0]!.terms;
    // A Spell phrase counts for each of its Terms, discounted by SPELL_PHRASE_WEIGHT.
    expect(juice).toMatchObject({ slug: "juice", lexical: { score: 0.6, phrase: "la pantalla esta apagada" } });
    expect(polish).toMatchObject({ slug: "polish", lexical: { score: 0.6, phrase: "la pantalla esta apagada" } });
    expect(results[0]!.terms.find((t) => t.slug === "softmax")!.lexical).toBeNull();
    expect(results[0]!.spells).toEqual([{ slug: "make-it-alive", name: "Make it alive", cosine: 1, phrase: "la pantalla esta apagada" }]);
  });

  it("fuses the rankings: a Term that is first in both beats one that is first in only one", async () => {
    const { results } = await run(["sin gracia"], 2);
    expect(results[0]!.terms).toHaveLength(2);
    expect(results[0]!.terms[0]!.rrf).toBeCloseTo(2 / 61, 6);
    expect(results[0]!.terms[0]!.rrf).toBeGreaterThan(results[0]!.terms[1]!.rrf);
  });

  it("combines the queries by fusing their rankings and reports each Term's rank per query", async () => {
    const out = await run(["this screen is lifeless", "se ve cruda", "loss is flat"], 3);
    expect(out.model).toBe(VAGUE_EMBEDDING_MODEL);
    expect(out.results.map((r) => r.query)).toEqual(["this screen is lifeless", "se ve cruda", "loss is flat"]);
    expect(out.combined).toHaveLength(3);
    const top = out.combined[0]!;
    expect(top.ranks).toHaveLength(3);
    expect(out.combined.map((c) => c.rrf)).toEqual([...out.combined.map((c) => c.rrf)].sort((a, b) => b - a));
    const underfitting = (await run(["this screen is lifeless", "se ve cruda", "loss is flat"], 4)).combined.find((c) => c.slug === "underfitting")!;
    expect(underfitting.ranks[2]).toBe(1);
  });

  it("ranks ties by slug and never repeats a Term", async () => {
    const { results } = await run(["no match at all"]);
    const slugs = results[0]!.terms.map((t) => t.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    expect(slugs).toEqual([...slugs].sort());
  });
});
