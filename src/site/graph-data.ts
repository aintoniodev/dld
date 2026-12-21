import { getRelativeLocaleUrl } from "astro:i18n";
import type { Dictionary, Lang, Paper, Term } from "../content/index.ts";
import type { GraphData, PanelTerm } from "../graph/types.ts";
import { labelTermLinks, termToMarkdown } from "../graph/markdown.ts";
import { buildTermBlocks } from "./build-term-blocks.ts";
import { UI } from "./i18n.ts";
import { termHref } from "./url-state.ts";
import { renderDialogue, renderFormula, renderProse } from "./prose.ts";

/** The URL of the page in `lang` with `slug` open in the panel (`?term=`), under the base path. */
export function termHrefInLang(lang: Lang, slug: string): string {
  return termHref(getRelativeLocaleUrl(lang), slug);
}

/** The Term's own page in `lang`, under the base path. */
export function termPageHref(lang: Lang, slug: string): string {
  return getRelativeLocaleUrl(lang, `terms/${slug}/`);
}

/** The Paper's own page in `lang`, under the base path. */
export function paperPageHref(lang: Lang, slug: string): string {
  return getRelativeLocaleUrl(lang, `papers/${slug}/`);
}

/** One Term as Markdown in `lang`, Term links kept as `[[slug|label]]` (see `graph/markdown.ts`). */
export function buildTermMarkdown(
  term: Term,
  lang: Lang,
  termsBySlug: ReadonlyMap<string, Term>,
  papersBySlug: ReadonlyMap<string, Paper>,
  sectionName: string,
): string {
  const content = term.content[lang];
  const nameOf = (slug: string) => termsBySlug.get(slug)?.name ?? slug;
  return termToMarkdown(
    {
      slug: term.slug,
      name: term.name,
      sectionName,
      short: content.short,
      definition: labelTermLinks(content.definition, nameOf),
      intuition: labelTermLinks(content.intuition, nameOf),
      formula: term.formula,
      heardInTheWild: labelTermLinks(content.heardInTheWild, nameOf),
      check: content.check ? labelTermLinks(content.check, nameOf) : undefined,
      avoid: content.avoid ? labelTermLinks(content.avoid, nameOf) : undefined,
      connectsTo: term.connectsTo.map((slug) => ({ slug, name: nameOf(slug) })),
      papers: term.papers.flatMap((slug) => {
        const paper = papersBySlug.get(slug);
        return paper ? [{ title: paper.title, year: paper.year, url: paper.url }] : [];
      }),
      sources: term.sources,
    },
    UI[lang],
  );
}

/** One Term's panel content in `lang`, fetched by the panel when the Term is opened. */
export function buildPanelTerm(dictionary: Dictionary, lang: Lang, term: Term): PanelTerm {
  const { sections, terms, papers, spells } = dictionary;
  const termsBySlug = new Map(terms.map((candidate) => [candidate.slug, candidate]));
  const papersBySlug = new Map(papers.map((paper) => [paper.slug, paper]));
  const spellsBySlug = new Map(spells.map((spell) => [spell.slug, spell]));
  const sectionName = sections.find((section) => section.slug === term.section)?.name ?? term.section;
  const href = (slug: string) => termHrefInLang(lang, slug);
  const content = term.content[lang];
  return {
    slug: term.slug,
    name: term.name,
    section: term.section,
    sectionName,
    pageHref: termPageHref(lang, term.slug),
    short: content.short,
    definitionHtml: renderProse(content.definition, termsBySlug, href),
    intuitionHtml: renderProse(content.intuition, termsBySlug, href),
    formulaHtml: term.formula ? renderFormula(term.formula) : undefined,
    heardHtml: renderDialogue(content.heardInTheWild, termsBySlug, href),
    avoidHtml: content.avoid ? renderProse(content.avoid, termsBySlug, href) : undefined,
    blocks: buildTermBlocks(term, lang, {
      termsBySlug,
      papersBySlug,
      spellsBySlug,
      termHref: href,
      paperHref: (slug) => paperPageHref(lang, slug),
    }),
    connectsTo: term.connectsTo.map((slug) => ({ slug, name: termsBySlug.get(slug)?.name ?? slug, href: href(slug) })),
    papers: term.papers.flatMap((slug) => {
      const paper = papersBySlug.get(slug);
      return paper ? [{ slug, title: paper.title, year: paper.year, href: paperPageHref(lang, slug) }] : [];
    }),
    markdown: buildTermMarkdown(term, lang, termsBySlug, papersBySlug, sectionName),
  };
}

/** The index the graph needs to draw, without any Term's content: names, Sections and Connections only. */
export function buildGraphData(dictionary: Dictionary, lang: Lang): GraphData {
  const { sections, terms, connections } = dictionary;
  return {
    lang,
    ui: UI[lang],
    sections: sections.map((section) => section.slug),
    // Only Sections that have Terms get a name here (the legend lists nothing else).
    sectionNames: Object.fromEntries(
      sections.filter((section) => terms.some((term) => term.section === section.slug)).map((section) => [section.slug, section.name]),
    ),
    order: terms.map((term) => term.slug),
    nodes: terms.map((term) => ({
      slug: term.slug,
      name: term.name,
      section: term.section,
      degree: term.connectsTo.length,
      pageHref: termPageHref(lang, term.slug),
    })),
    connections: connections.map(({ source, target }) => ({ source, target })),
    termBase: `${import.meta.env.BASE_URL}data/${lang}/terms/`,
  };
}
