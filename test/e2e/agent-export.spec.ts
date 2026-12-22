import { expect, test } from "@playwright/test";
import { BASE } from "./helpers.ts";

// The export for coding agents, served by the real Worker under the base path.

test.describe("/llms.txt", () => {
  test("responds as plain text with the dictionary's Terms by Section and its Spells", async ({ request }) => {
    const response = await request.get(`${BASE}/llms.txt`, { maxRedirects: 0 });

    expect(response.status()).toBe(200);
    expect(response.headers()["content-type"]).toContain("text/plain");
    const text = await response.text();
    expect(text.startsWith("# Words for the Singularity\n\n> ")).toBe(true);
    expect(text).toContain("## Evaluation");
    expect(text).toMatch(/- \[Perplexity\]\(https:\/\/aintonio\.dev\/deeplearningdictionary\/en\/terms\/perplexity\/\): Measures how surprised/);
    expect(text).toContain("  Vague words: how well it predicts text; is the model surprised");
    expect(text).toContain("  Sources: Attention Is All You Need (2017) <https://arxiv.org/abs/1706.03762>; The Illustrated Transformer <https://jalammar.github.io/illustrated-transformer/>");
    expect(text).toContain("## Spells");
    expect(text).toContain("- Compare two language models: Two language models need a fair, repeatable comparison. -> [Perplexity]");
    expect(text).toContain("(https://aintonio.dev/deeplearningdictionary/data/terms.json)");
  });

  test("links to Term pages that exist", async ({ request }) => {
    const text = await (await request.get(`${BASE}/llms.txt`)).text();
    const link = text.match(/\]\(https:\/\/aintonio\.dev(\/deeplearningdictionary\/en\/terms\/perplexity\/)\)/)!;
    expect((await request.get(link[1]!, { maxRedirects: 0 })).status()).toBe(200);
  });
});

test.describe("/data/terms.json", () => {
  test("lists every Term with both languages, its Check, and the Spells", async ({ request }) => {
    const response = await request.get(`${BASE}/data/terms.json`, { maxRedirects: 0 });

    expect(response.status()).toBe(200);
    expect(response.headers()["content-type"]).toContain("application/json");
    const data = await response.json();
    expect(data.terms.length).toBeGreaterThan(10);
    const perplexity = data.terms.find((term: { slug: string }) => term.slug === "perplexity");
    expect(perplexity).toMatchObject({
      name: "Perplexity",
      section: "evaluation",
      spells: ["compare-two-language-models"],
      url: { en: `https://aintonio.dev${BASE}/en/terms/perplexity/`, es: `https://aintonio.dev${BASE}/terms/perplexity/` },
    });
    expect(perplexity.connections).toContain("benchmark");
    expect(perplexity.en.check).toContain("same held-out text");
    expect(perplexity.es.check).toContain("mismo texto de validación");
    expect(perplexity.en.replaces).toEqual(["how well it predicts text", "is the model surprised"]);
    const attention = data.terms.find((term: { slug: string }) => term.slug === "attention");
    expect(attention.papers).toMatchObject([{ slug: "attention-is-all-you-need", year: 2017 }]);
    expect(attention.sources).toEqual([{ title: "The Illustrated Transformer", url: "https://jalammar.github.io/illustrated-transformer/" }]);
    expect(data.spells.map((spell: { slug: string }) => spell.slug)).toEqual(["compare-two-language-models"]);
    expect(data.spells[0].terms).toEqual(["perplexity", "benchmark"]);
  });
});
