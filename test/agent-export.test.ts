import { describe, expect, it } from "vitest";
import { EMBEDDING_MODEL, type Embeddings } from "../src/content/embeddings.ts";
import { loadDictionary, type Dictionary } from "../src/content/index.ts";
import { buildLlmsTxt, buildTermsExport, type ExportContext } from "../src/site/agent-export.ts";

const BASE = "https://aintonio.dev/deeplearningdictionary";
const ctx: ExportContext = {
  termUrl: (lang, slug) => `${BASE}${lang === "en" ? "/en" : ""}/terms/${slug}/`,
  dataUrl: `${BASE}/data/terms.json`,
  homeUrl: `${BASE}/en/`,
};

async function load(): Promise<Dictionary> {
  const result = await loadDictionary(`${import.meta.dirname}/fixtures/valid`);
  if (!result.ok) throw new Error(JSON.stringify(result.errors));
  return result.dictionary;
}

const embeddings: Embeddings = {
  model: EMBEDDING_MODEL,
  dims: 2,
  terms: {
    softmax: { hash: "", vector: [1, 0] },
    attention: { hash: "", vector: [0.9, 0.1] },
    dropout: { hash: "", vector: [0, 1] },
    removed: { hash: "", vector: [1, 0] },
  },
};

describe("/data/terms.json", () => {
  it("has per Term the slug, name, Section, Papers, Connections, Spells and similar Terms", async () => {
    const data = buildTermsExport(await load(), embeddings, ctx);
    const softmax = data.terms.find((t) => t.slug === "softmax")!;
    expect(softmax).toMatchObject({
      slug: "softmax",
      name: "Softmax",
      section: "fundamentals",
      papers: [
        {
          slug: "attention-is-all-you-need",
          title: "Attention Is All You Need",
          authors: ["Ashish Vaswani", "Noam Shazeer"],
          year: 2017,
          url: "https://arxiv.org/abs/1706.03762",
        },
      ],
      sources: [
        { title: "Softmax function", url: "https://en.wikipedia.org/wiki/Softmax_function" },
        { title: "PyTorch documentation, torch.nn.Softmax", url: "https://docs.pytorch.org/docs/stable/generated/torch.nn.Softmax.html" },
      ],
      connections: ["attention"],
      spells: ["weigh-the-inputs"],
      url: { en: `${BASE}/en/terms/softmax/`, es: `${BASE}/terms/softmax/` },
    });
    // Neighbours come from the embeddings, best first, and only name Terms that exist.
    expect(softmax.similar.map((s) => s.slug)).toEqual(["attention", "dropout"]);
    expect(softmax.similar[0]!.score).toBeCloseTo(0.994, 3);
  });

  it("has per language the short definition, definition, intuition, Check and replaces", async () => {
    const data = buildTermsExport(await load(), embeddings, ctx);
    const softmax = data.terms.find((t) => t.slug === "softmax")!;
    expect(softmax.en).toEqual({
      short: "Turns scores into probabilities that sum to one.",
      definition: `Softmax exponentiates and normalises scores; [attention layers](${BASE}/en/terms/attention/) use it.`,
      intuition: "Like splitting a pie by votes.",
      check: "The outputs are all positive and sum to 1.",
      replaces: ["make the scores add up", "pick the most likely one"],
    });
    expect(softmax.es.replaces).toEqual(["que las puntuaciones sumen uno"]);
    expect(softmax.es.definition).toContain(`(${BASE}/terms/attention/)`);
    const dropout = data.terms.find((t) => t.slug === "dropout")!;
    expect(dropout.papers).toEqual([]);
    expect(dropout.sources).toEqual([]);
    expect(dropout.en.check).toBeNull();
    expect(dropout.en.replaces).toEqual([]);
  });

  it("lists every Spell with its problem in both languages, vague words and Terms", async () => {
    const data = buildTermsExport(await load(), embeddings, ctx);
    expect(data.spells).toEqual([
      {
        slug: "weigh-the-inputs",
        name: "Weigh the inputs",
        problem: {
          en: "A model has to focus on the inputs that matter and ignore the rest.",
          es: "Un modelo tiene que centrarse en las entradas que importan e ignorar el resto.",
        },
        vague: ["que mire lo importante", "más foco"],
        terms: ["attention", "softmax"],
        alsoConsidered: [],
        cast: "2026-12-17",
      },
    ]);
    expect(data.sections.map((s) => s.slug)).toEqual(["fundamentals", "regularization", "attention-transformers"]);
  });

  it("keeps at most 5 similar Terms, and none without embeddings", async () => {
    const dictionary = await load();
    const many: Embeddings = { ...embeddings, terms: { ...embeddings.terms } };
    expect(buildTermsExport(dictionary, many, ctx).terms.every((t) => t.similar.length <= 5)).toBe(true);
    expect(buildTermsExport(dictionary, undefined, ctx).terms.every((t) => t.similar.length === 0)).toBe(true);
  });
});

describe("/llms.txt", () => {
  it("follows llmstxt.org: an H1, a blockquote summary, then H2 sections of links", async () => {
    const text = buildLlmsTxt(await load(), ctx);
    const lines = text.split("\n");
    expect(lines[0]).toBe("# Words for the Singularity");
    expect(lines[2]).toMatch(/^> /);
    expect(lines.filter((line) => line.startsWith("## "))).toEqual(["## Fundamentals", "## Regularization", "## Attention & Transformers", "## Spells", "## Optional"]);
  });

  it("lists each Term as a link with its short definition, then its vague words", async () => {
    const text = buildLlmsTxt(await load(), ctx);
    expect(text).toContain(
      `- [Softmax](${BASE}/en/terms/softmax/): Turns scores into probabilities that sum to one.\n  Vague words: make the scores add up; pick the most likely one\n`,
    );
    // A Term with no vague words gets no such line.
    expect(text).toMatch(/\[Dropout\]\([^)]*\): [^\n]*\n(?!  Vague)/);
  });

  it("lists a Term's Papers first, then its other sources, on one Sources line, and none for a Term without", async () => {
    const text = buildLlmsTxt(await load(), ctx);
    expect(text).toContain(
      "  Sources: Attention Is All You Need (2017) <https://arxiv.org/abs/1706.03762>; Softmax function <https://en.wikipedia.org/wiki/Softmax_function>; PyTorch documentation, torch.nn.Softmax <https://docs.pytorch.org/docs/stable/generated/torch.nn.Softmax.html>\n",
    );
    expect(text).toContain("  Sources: Attention Is All You Need (2017) <https://arxiv.org/abs/1706.03762>\n");
    expect(text.split("\n").filter((line) => line.startsWith("  Sources:"))).toHaveLength(2);
    const dropout = text.split("\n").findIndex((line) => line.startsWith("- [Dropout]"));
    expect(text.split("\n")[dropout + 1]).not.toMatch(/^  Sources:/);
  });

  it("lists each Spell as its problem and the Terms cast", async () => {
    const text = buildLlmsTxt(await load(), ctx);
    expect(text).toContain(
      `- Weigh the inputs: A model has to focus on the inputs that matter and ignore the rest. -> [Attention](${BASE}/en/terms/attention/), [Softmax](${BASE}/en/terms/softmax/)`,
    );
    expect(text).toContain("  Vague words: que mire lo importante; más foco");
    expect(text).toContain(`(${BASE}/data/terms.json)`);
  });

  it("leaves out Sections with no Terms and the Spells heading when there are no Spells", async () => {
    const dictionary = await load();
    const text = buildLlmsTxt({ ...dictionary, sections: [...dictionary.sections, { slug: "empty", name: "Empty" }], spells: [] }, ctx);
    expect(text).not.toContain("## Empty");
    expect(text).not.toContain("## Spells");
  });
});
