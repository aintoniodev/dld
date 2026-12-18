import { describe, expect, it } from "vitest";
import { normalize, search, type SearchRecord } from "../src/search/match.ts";
import { readQueryParam, withQueryParam } from "../src/site/url-state.ts";
import { buildSearchIndex, plainText } from "../src/site/search-index.ts";
import type { Dictionary, Term } from "../src/content/index.ts";
import { carryParams } from "../src/site/language-links.ts";

const terms: SearchRecord[] = [
  { slug: "softmax", name: "Softmax", text: "Convierte puntuaciones en probabilidades que suman uno." },
  { slug: "attention", name: "Attention", text: "La attention (mezclar información prestando atención a lo relevante) construye cada salida como una media ponderada." },
  { slug: "dropout", name: "Dropout", text: "Apaga neuronas al azar durante el entrenamiento para reducir el overfitting (memorizar los datos de entrenamiento)." },
  { slug: "transformer", name: "Transformer", text: "Arquitectura basada en self-attention (atención entre posiciones), sin recurrencia." },
];

describe("normalize", () => {
  it("lowercases and strips accents, so Spanish matches with or without them", () => {
    expect(normalize("Atención")).toBe("atencion");
    expect(normalize("  SOBREAJUSTE ")).toBe("sobreajuste");
    expect(normalize("Ñandú")).toBe("nandu");
  });
});

describe("search", () => {
  it("returns null for an empty or blank query: no search, nothing highlighted", () => {
    expect(search(terms, "")).toBeNull();
    expect(search(terms, "   ")).toBeNull();
  });

  it("matches the Term's name", () => {
    expect(search(terms, "drop")).toEqual(["dropout"]);
  });

  it("matches the definition", () => {
    expect(search(terms, "probabilidades")).toEqual(["softmax"]);
  });

  it("matches an English Term name together with Spanish definition text", () => {
    expect(search(terms, "attention ponderada")).toEqual(["attention"]);
    expect(search(terms, "dropout memorizar")).toEqual(["dropout"]);
  });

  it("is accent-insensitive in both directions", () => {
    expect(search(terms, "atencion")).toEqual(["attention", "transformer"]);
    expect(search(terms, "ATENCIÓN")).toEqual(["attention", "transformer"]);
    expect(search(terms, "recurrencia")).toEqual(["transformer"]);
  });

  it("requires every word of the query, in any order", () => {
    expect(search(terms, "media ponderada")).toEqual(["attention"]);
    expect(search(terms, "ponderada media")).toEqual(["attention"]);
    expect(search(terms, "media softmax")).toEqual([]);
  });

  it("ranks name matches before definition matches, then keeps dictionary order", () => {
    const list: SearchRecord[] = [
      { slug: "a", name: "Alpha", text: "mentions beta here" },
      { slug: "b", name: "Beta", text: "plain" },
      { slug: "c", name: "Gamma", text: "also beta" },
    ];
    expect(search(list, "beta")).toEqual(["b", "a", "c"]);
  });

  it("finds nothing for a word that is nowhere", () => {
    expect(search(terms, "zzz")).toEqual([]);
  });
});

describe("search (forgiving)", () => {
  it("finds a Term despite a misspelling in its name", () => {
    expect(search(terms, "sofmax")).toEqual(["softmax"]);
    expect(search(terms, "dropuot")).toEqual(["dropout"]);
    expect(search(terms, "transfromer")).toEqual(["transformer"]);
  });

  it("finds a Term from the start of a word, with or without accents", () => {
    expect(search(terms, "transf")).toEqual(["transformer"]);
    expect(search(terms, "probab")).toEqual(["softmax"]);
    expect(search(terms, "ponder")).toEqual(["attention"]);
    expect(search(terms, "posic")).toEqual(["transformer"]);
  });

  it("does not let short words wander: three letters must match as typed", () => {
    expect(search(terms, "sof")).toEqual(["softmax"]);
    expect(search(terms, "xyz")).toEqual([]);
  });

  it("returns at most 15 Terms, best first, then in dictionary order", () => {
    const many: SearchRecord[] = Array.from({ length: 40 }, (_, i) => ({ slug: `t${i}`, name: `Term ${i}`, text: "gradient" }));
    many.push({ slug: "gradient", name: "Gradient", text: "the slope" });
    const found = search(many, "gradient");
    expect(found).toHaveLength(15);
    expect(found?.[0]).toBe("gradient");
    expect(found?.slice(1)).toEqual(Array.from({ length: 14 }, (_, i) => `t${i}`));
  });

  it("drops weak matches when there is a much better one", () => {
    const list: SearchRecord[] = [
      { slug: "weak", name: "Zeta", text: "talks about softmex once" },
      { slug: "strong", name: "Softmax", text: "turns scores into probabilities" },
    ];
    expect(search(list, "softmax")).toEqual(["strong"]);
  });

  it("keeps weak matches when they are all there is", () => {
    const list: SearchRecord[] = [{ slug: "weak", name: "Zeta", text: "talks about softmex once" }];
    expect(search(list, "softmax")).toEqual(["weak"]);
  });

  it("still requires every word, each allowed its own spelling slip", () => {
    expect(search(terms, "media ponderda")).toEqual(["attention"]);
    expect(search(terms, "sofmax ponderada")).toEqual([]);
  });
});

describe("q URL state", () => {
  it("reads the query, and nothing when it is absent or blank", () => {
    expect(readQueryParam("?q=drop")).toBe("drop");
    expect(readQueryParam("?term=x&q=media%20ponderada")).toBe("media ponderada");
    expect(readQueryParam("")).toBe("");
    expect(readQueryParam("?q=%20%20")).toBe("");
  });

  it("writes the query and leaves other parameters alone", () => {
    expect(withQueryParam("", "drop")).toBe("?q=drop");
    expect(withQueryParam("?term=softmax", "drop")).toBe("?term=softmax&q=drop");
    expect(withQueryParam("?q=old&term=softmax", "new")).toBe("?q=new&term=softmax");
  });

  it("removes q for an empty query", () => {
    expect(withQueryParam("?q=drop", "")).toBe("");
    expect(withQueryParam("?term=softmax&q=drop", "")).toBe("?term=softmax");
  });
});

describe("plainText", () => {
  const byName = new Map([["softmax", { name: "Softmax" }]]) as unknown as ReadonlyMap<string, Term>;

  it("keeps the label of Term links and drops Markdown", () => {
    expect(plainText("Uses a [[softmax|función softmax]] and *italics* with `code`.", byName)).toBe("Uses a función softmax and italics with code.");
  });

  it("falls back to the Term's name when a link has no label", () => {
    expect(plainText("See [[softmax]].", byName)).toBe("See Softmax.");
  });

  it("joins paragraphs with a space and decodes entities", () => {
    expect(plainText("One & two.\n\nThree < four.", byName)).toBe("One & two. Three < four.");
  });
});

describe("buildSearchIndex", () => {
  const term = (slug: string, name: string): Term => ({
    slug,
    name,
    section: "s",
    papers: [],
    sources: [],
    formula: undefined,
    connectsTo: [],
    spells: [],
    content: {
      es: { short: `Corto ${name}`, definition: `Definición de [[${slug}|${name}]] con atención.`, intuition: "i", heardInTheWild: "h", check: undefined, avoid: undefined, replaces: [] },
      en: { short: `Short ${name}`, definition: `Definition of ${name}.`, intuition: "i", heardInTheWild: "h", check: undefined, avoid: undefined, replaces: [] },
    },
  });
  const dictionary = { terms: [term("a", "Alpha"), term("b", "Beta")] } as unknown as Dictionary;

  it("has one record per Term, in dictionary order, with the active language's text", () => {
    const es = buildSearchIndex(dictionary, "es");
    expect(es.map((e) => e.slug)).toEqual(["a", "b"]);
    expect(es[0]?.name).toBe("Alpha");
    expect(es[0]?.text).toContain("Corto Alpha");
    expect(es[0]?.text).toContain("Definición de Alpha con atención.");
    expect(buildSearchIndex(dictionary, "en")[0]?.text).toContain("Definition of Alpha.");
  });

  it("does not leak the other language's text", () => {
    expect(buildSearchIndex(dictionary, "en")[0]?.text).not.toContain("Definición");
  });

  it("is searchable end to end, accent-insensitively", () => {
    expect(search(buildSearchIndex(dictionary, "es"), "atencion")).toEqual(["a", "b"]);
  });
});

describe("language links", () => {
  it("carries the open Term and the query into the other language's link", () => {
    expect(carryParams("/deeplearningdictionary/en/", "?q=drop&term=softmax")).toBe("/deeplearningdictionary/en/?q=drop&term=softmax");
  });

  it("drops a carried parameter that is no longer in the URL", () => {
    expect(carryParams("/deeplearningdictionary/en/?q=old&term=x", "?term=softmax")).toBe("/deeplearningdictionary/en/?term=softmax");
    expect(carryParams("/deeplearningdictionary/en/", "")).toBe("/deeplearningdictionary/en/");
  });
});
