import { getRelativeLocaleUrl } from "astro:i18n";
import type { Dictionary, Lang } from "../content/index.ts";
import type { GraphData, PanelTerm } from "../graph/types.ts";
import { labelTermLinks, termToMarkdown } from "../graph/markdown.ts";
import { buildTermBlocks } from "./build-term-blocks.ts";
import { UI } from "./i18n.ts";
import { renderDialogue, renderFormula, renderProse } from "./prose.ts";

/** The URL of the page in `lang` with `slug` open in the panel (`?term=`), under the base path. */
export function termHref(lang: Lang, slug: string): string {
  return `${getRelativeLocaleUrl(lang)}?term=${encodeURIComponent(slug)}`;
}

/** Everything the graph and the panel need for one language, ready to serialise. */
export function buildGraphData(dictionary: Dictionary, lang: Lang): GraphData {
  const { sections, terms, papers, connections } = dictionary;
  const termsBySlug = new Map(terms.map((term) => [term.slug, term]));
  const papersBySlug = new Map(papers.map((paper) => [paper.slug, paper]));
  const sectionNames = new Map(sections.map((section) => [section.slug, section.name]));
  const href = (slug: string) => termHref(lang, slug);

  const ui = UI[lang];
  const nameOf = (slug: string) => termsBySlug.get(slug)?.name ?? slug;
  const panelTerms: Record<string, PanelTerm> = {};
  for (const term of terms) {
    const content = term.content[lang];
    const sectionName = sectionNames.get(term.section) ?? term.section;
    panelTerms[term.slug] = {
      slug: term.slug,
      name: term.name,
      section: term.section,
      sectionName,
      short: content.short,
      definitionHtml: renderProse(content.definition, termsBySlug, href),
      intuitionHtml: renderProse(content.intuition, termsBySlug, href),
      formulaHtml: term.formula ? renderFormula(term.formula) : undefined,
      heardHtml: renderDialogue(content.heardInTheWild, termsBySlug, href),
      avoidHtml: content.avoid ? renderProse(content.avoid, termsBySlug, href) : undefined,
      blocks: buildTermBlocks(term, lang, {
        termsBySlug,
        papersBySlug,
        termHref: href,
        paperHref: (slug) => getRelativeLocaleUrl(lang, `papers/${slug}/`),
      }),
      connectsTo: term.connectsTo.map((slug) => ({ slug, name: termsBySlug.get(slug)?.name ?? slug, href: href(slug) })),
      papers: term.papers.flatMap((slug) => {
        const paper = papersBySlug.get(slug);
        return paper ? [{ slug, title: paper.title, year: paper.year, href: getRelativeLocaleUrl(lang, `papers/${slug}/`) }] : [];
      }),
      markdown: termToMarkdown(
        {
          slug: term.slug,
          name: term.name,
          sectionName,
          short: content.short,
          definition: labelTermLinks(content.definition, nameOf),
          intuition: labelTermLinks(content.intuition, nameOf),
          formula: term.formula,
          heardInTheWild: labelTermLinks(content.heardInTheWild, nameOf),
          avoid: content.avoid ? labelTermLinks(content.avoid, nameOf) : undefined,
          connectsTo: term.connectsTo.map((slug) => ({ slug, name: termsBySlug.get(slug)?.name ?? slug })),
          papers: term.papers.flatMap((slug) => {
            const paper = papersBySlug.get(slug);
            return paper ? [{ title: paper.title, year: paper.year, url: paper.url }] : [];
          }),
        },
        ui,
      ),
    };
  }

  return {
    lang,
    ui,
    sections: sections.map((section) => section.slug),
    order: terms.map((term) => term.slug),
    nodes: terms.map((term) => ({ slug: term.slug, name: term.name, section: term.section, degree: term.connectsTo.length })),
    edges: connections.map(({ source, target }) => ({ source, target })),
    terms: panelTerms,
  };
}
