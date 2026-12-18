import type { Lang, Paper, Spell, Term } from "../content/index.ts";
import { UI } from "./i18n.ts";
import { escapeHtml } from "./escape.ts";
import { renderDialogue, renderFormula, renderProse, type TermHref } from "./prose.ts";
import { TERM_BLOCK_IDS, type TermBlock, type TermBlockId } from "./term-blocks.ts";

export interface TermBlockContext {
  termsBySlug: ReadonlyMap<string, Term>;
  papersBySlug: ReadonlyMap<string, Paper>;
  /** Every Spell by slug; a Term's `spells` are looked up here. */
  spellsBySlug: ReadonlyMap<string, Spell>;
  /** Where a link to another Term points (`?term=` in the panel, `#slug` in the list). */
  termHref: TermHref;
  paperHref(slug: string): string;
}

/** Text that rolls up and out on hover, replaced by a copy of itself (see `.roll` in the styles); the copy is generated content, so it is read once. */
function roll(text: string): string {
  return `<span class="roll" data-roll="${escapeHtml(text)}"><span>${escapeHtml(text)}</span></span>`;
}

/** The blocks of one Term in `lang`, in the shared order; blocks the Term has no content for are left out. */
export function buildTermBlocks(term: Term, lang: Lang, context: TermBlockContext): TermBlock[] {
  const { termsBySlug, papersBySlug, spellsBySlug, termHref, paperHref } = context;
  const ui = UI[lang];
  const content = term.content[lang];

  const connects = term.connectsTo.map(
    (slug) => `<li><a href="${escapeHtml(termHref(slug))}" data-term="${escapeHtml(slug)}">${roll(termsBySlug.get(slug)?.name ?? slug)}</a></li>`,
  );
  const papers = term.papers.flatMap((slug) => {
    const paper = papersBySlug.get(slug);
    return paper ? [`<li><a href="${escapeHtml(paperHref(slug))}">${escapeHtml(paper.title)} (${paper.year})</a></li>`] : [];
  });
  const sources = term.sources.map(
    (source) => `<li><a href="${escapeHtml(source.url)}" rel="noopener">${escapeHtml(source.title)}</a></li>`,
  );

  // Each Spell the Term is cast in, with a link to every other Term listed in it.
  const spells = term.spells.flatMap((slug) => {
    const spell = spellsBySlug.get(slug);
    if (!spell) return [];
    const siblings = [...spell.terms, ...spell.alsoConsidered]
      .filter((other) => other !== term.slug)
      .map((other) => `<li><a href="${escapeHtml(termHref(other))}" data-term="${escapeHtml(other)}">${roll(termsBySlug.get(other)?.name ?? other)}</a></li>`);
    return [`<li><p class="panel-spell-name">${escapeHtml(spell.name)}</p><ul class="panel-chips">${siblings.join("")}</ul></li>`];
  });

  const blocks: Record<TermBlockId, TermBlock | undefined> = {
    short: { id: "short", html: escapeHtml(content.short) },
    definition: { id: "definition", html: renderProse(content.definition, termsBySlug, termHref) },
    intuition: { id: "intuition", heading: ui.intuition, html: renderProse(content.intuition, termsBySlug, termHref) },
    formula: term.formula ? { id: "formula", label: ui.formula, html: renderFormula(term.formula) } : undefined,
    heard: { id: "heard", heading: ui.heardInTheWild, html: renderDialogue(content.heardInTheWild, termsBySlug, termHref) },
    check: content.check ? { id: "check", heading: ui.check, html: renderProse(content.check, termsBySlug, termHref) } : undefined,
    avoid: content.avoid ? { id: "avoid", heading: ui.avoid, html: renderProse(content.avoid, termsBySlug, termHref) } : undefined,
    connects: connects.length > 0 ? { id: "connects", heading: ui.connectsTo, html: `<ul class="panel-chips">${connects.join("")}</ul>` } : undefined,
    spells: spells.length > 0 ? { id: "spells", heading: ui.spells, html: `<ul class="panel-spells">${spells.join("")}</ul>` } : undefined,
    papers: papers.length > 0 ? { id: "papers", heading: ui.papers, html: `<ul class="panel-papers">${papers.join("")}</ul>` } : undefined,
    sources: sources.length > 0 ? { id: "sources", heading: ui.sources, html: `<ul class="panel-papers">${sources.join("")}</ul>` } : undefined,
  };
  return TERM_BLOCK_IDS.flatMap((id) => blocks[id] ?? []);
}
