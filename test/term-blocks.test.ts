import { describe, expect, it } from "vitest";
import type { Paper, Spell, Term } from "../src/content/index.ts";
import { buildTermBlocks } from "../src/site/build-term-blocks.ts";
import { renderTermBlocks, selectTermBlocks, TERM_BLOCK_IDS } from "../src/site/term-blocks.ts";

const softmax: Term = {
  slug: "softmax",
  name: "Softmax",
  section: "basics",
  papers: ["attention-is-all-you-need"],
  sources: [{ title: "Softmax <function>", url: "https://en.wikipedia.org/wiki/Softmax_function" }],
  formula: "\\sigma(z)_i = \\frac{e^{z_i}}{\\sum_j e^{z_j}}",
  content: {
    es: { short: "Convierte <números> en probabilidades.", definition: "Ver [[attention]].", intuition: "Un reparto.", heardInTheWild: "— A: ¿Qué hace?\n— B: Normaliza.", check: "Las salidas suman 1.", avoid: "Confundir con [[attention|atención]].", replaces: [] },
    en: { short: "Turns scores into probabilities.", definition: "See [[attention]].", intuition: "A split.", heardInTheWild: "— A: What does it do?\n— B: Normalises.", check: "The outputs sum to 1.", avoid: undefined, replaces: [] },
  },
  connectsTo: ["attention"],
  spells: ["pick-one"],
};
const attention: Term = {
  ...softmax,
  slug: "attention",
  name: "Attention",
  formula: undefined,
  papers: [],
  sources: [],
  connectsTo: [],
  spells: [],
  content: { es: { ...softmax.content.es, check: undefined, avoid: undefined }, en: { ...softmax.content.en, check: undefined } },
};
const spell: Spell = { slug: "pick-one", name: "Pick one of many", problem: { en: "p", es: "p" }, vague: ["choose"], terms: ["softmax", "attention"], alsoConsidered: [], cast: "2026-12-17" };
const paper: Paper = { slug: "attention-is-all-you-need", title: "Attention Is All You Need", authors: [], year: 2017, url: "https://example.org", added: "2026-01-01", terms: ["softmax"] };

const context = {
  termsBySlug: new Map([softmax, attention].map((term) => [term.slug, term])),
  papersBySlug: new Map([[paper.slug, paper]]),
  spellsBySlug: new Map([[spell.slug, spell]]),
  termHref: (slug: string) => `?term=${slug}`,
  paperHref: (slug: string) => `/papers/${slug}/`,
};
const view = { classPrefix: "panel", idPrefix: "panel", headingLevel: 3 } as const;

describe("a Term's blocks", () => {
  it("come in the shared order, with the headings of the language", () => {
    const blocks = buildTermBlocks(softmax, "es", context);
    expect(blocks.map((block) => block.id)).toEqual([...TERM_BLOCK_IDS]);
    expect(blocks.flatMap((block) => block.heading ?? [])).toEqual(["Intuición", "Se oye por ahí", "Check", "Ojo con", "Conecta con", "Spells", "Artículos", "Fuentes"]);
    expect(buildTermBlocks(softmax, "en", context).flatMap((block) => block.heading ?? [])).toEqual(["Intuition", "Heard in the wild", "Check", "Connects to", "Spells", "Papers", "Sources"]);
  });

  it("leave out the blocks the Term has nothing for", () => {
    const ids = buildTermBlocks(attention, "en", context).map((block) => block.id);
    expect(ids).toEqual(["short", "definition", "intuition", "heard"]);
  });

  it("put the formula right after the short definition, before the full one", () => {
    expect(TERM_BLOCK_IDS).toEqual(["short", "formula", "definition", "intuition", "heard", "check", "avoid", "connects", "spells", "papers", "sources"]);
  });

  it("show the Check after Heard in the wild, and each Spell with links to its sibling Terms", () => {
    const html = renderTermBlocks(buildTermBlocks(softmax, "en", context), view);
    expect(html.indexOf("Heard in the wild")).toBeLessThan(html.indexOf("<h3>Check</h3>"));
    expect(html).toContain("<h3>Check</h3><div><p>The outputs sum to 1.</p>");
    expect(html).toContain('<p class="panel-spell-name">Pick one of many</p>');
    expect(html).toMatch(/panel-spell-name">Pick one of many<\/p><ul class="panel-chips"><li><a href="\?term=attention"/);
    expect(/panel-spell-name.*?<\/ul>/.exec(html)![0]).not.toContain('data-term="softmax"');
  });

  it("render the same entry for any view that picks a subset, keeping the order", () => {
    const blocks = buildTermBlocks(softmax, "es", context);
    const list = renderTermBlocks(selectTermBlocks(blocks, ["definition", "formula", "short"]), { classPrefix: "term", idPrefix: "softmax", headingLevel: 4 });
    expect(list.indexOf("term-short")).toBeLessThan(list.indexOf("term-formula"));
    expect(list.indexOf("term-formula")).toBeLessThan(list.indexOf("term-definition"));
    expect(list).toContain('role="group" aria-label="Fórmula"');
    expect(list).toContain("katex-html");
    expect(list).not.toContain("Intuición");
    expect(list).toContain('<a href="?term=attention" data-term="attention">Attention</a>');
  });

  it("escape the short definition and render headings at the level of the view", () => {
    const blocks = buildTermBlocks(softmax, "es", context);
    const html = renderTermBlocks(blocks, view);
    expect(html).toContain("Convierte &lt;números&gt; en probabilidades.");
    expect(html).toContain("<h3>Intuición</h3>");
    expect(html).toContain('<nav aria-labelledby="panel-connects"><h3 id="panel-connects">Conecta con</h3>');
    expect(html).toContain('<a href="/papers/attention-is-all-you-need/">Attention Is All You Need (2017)</a>');
    expect(html).toContain(
      '<h3>Fuentes</h3><ul class="panel-papers"><li><a href="https://en.wikipedia.org/wiki/Softmax_function" rel="noopener">Softmax &lt;function&gt;</a></li></ul>',
    );
    expect(html.indexOf("Artículos")).toBeLessThan(html.indexOf("Fuentes"));
    expect(html).toContain('<a href="?term=attention" data-term="attention"><span class="roll" data-roll="Attention"><span>Attention</span></span></a>');
    expect(renderTermBlocks(blocks, { ...view, headingLevel: 4, idPrefix: "softmax" })).toContain('<h4 id="softmax-connects">');
  });
});

describe("Heard in the wild", () => {
  it("keeps one paragraph per line in reading order, with each speaker's label marked", () => {
    const html = renderTermBlocks(selectTermBlocks(buildTermBlocks(softmax, "en", context), ["heard"]), view);
    expect(html).toContain(
      '<p><span class="dialogue-speaker">— A: </span>What does it do?</p><p><span class="dialogue-speaker">— B: </span>Normalises.</p>',
    );
  });

  it("leaves a line without a speaker label as it is", () => {
    const loose: Term = { ...softmax, content: { ...softmax.content, en: { ...softmax.content.en, heardInTheWild: "Just a line." } } };
    expect(renderTermBlocks(selectTermBlocks(buildTermBlocks(loose, "en", context), ["heard"]), view)).toContain("<p>Just a line.</p>");
  });
});

describe("a Term page's blocks", () => {
  it("take their headings one level below the page's title", () => {
    const html = renderTermBlocks(buildTermBlocks(softmax, "en", context), { classPrefix: "term-page", idPrefix: "term-page", headingLevel: 2 });
    expect(html).toContain("<h2>Intuition</h2>");
    expect(html).toContain('<h2 id="term-page-connects">Connects to</h2>');
    expect(html).toContain('class="term-page-short"');
  });
});
