// The blocks of a Term's entry, defined once. The side panel, the text list and (later) the Term pages
// all render the same `TermBlock`s through `renderTermBlocks`, so their order, headings and content
// cannot drift apart. Client-safe: no Markdown or KaTeX here (see `build-term-blocks.ts`).
import { escapeHtml } from "./escape.ts";

/** Every block, in the order an entry shows them. A view that shows fewer filters this list, keeping the order. */
export const TERM_BLOCK_IDS = ["short", "formula", "definition", "intuition", "heard", "check", "avoid", "connects", "spells", "papers", "sources"] as const;

export type TermBlockId = (typeof TERM_BLOCK_IDS)[number];

export interface TermBlock {
  id: TermBlockId;
  /** Visible heading; absent for blocks that have none (short definition, definition, formula). */
  heading?: string;
  /** Accessible name for blocks that have no visible heading (the formula). */
  label?: string;
  /** The content as HTML, rendered at build time (the short definition is escaped text). */
  html: string;
}

export interface TermBlockView {
  /** Prefix of the class names (`panel` -> `panel-definition`, `panel-avoid`...). */
  classPrefix: string;
  /** Prefix of the ids a heading needs to name its region; must be unique on the page. */
  idPrefix: string;
  /** Heading level of the block headings. */
  headingLevel: 2 | 3 | 4;
}

/** The blocks of `blocks` named by `ids`, in the shared order. */
export function selectTermBlocks(blocks: readonly TermBlock[], ids: readonly TermBlockId[]): TermBlock[] {
  return blocks.filter((block) => ids.includes(block.id));
}

function renderBlock(block: TermBlock, view: TermBlockView): string {
  const { classPrefix: p, idPrefix, headingLevel: level } = view;
  const heading = block.heading ? `<h${level}>${escapeHtml(block.heading)}</h${level}>` : "";
  switch (block.id) {
    case "short":
      return `<p class="${p}-short">${block.html}</p>`;
    case "definition":
      return `<div class="${p}-definition">${block.html}</div>`;
    case "formula":
      return `<div class="${p}-formula" role="group" aria-label="${escapeHtml(block.label ?? "")}">${block.html}</div>`;
    case "heard":
      return `<section>${heading}<div class="${p}-dialogue">${block.html}</div></section>`;
    case "check":
      return `<section class="${p}-check">${heading}<div>${block.html}</div></section>`;
    case "avoid":
      return `<section class="${p}-avoid">${heading}<div>${block.html}</div></section>`;
    case "connects": {
      const id = `${idPrefix}-connects`;
      return `<nav aria-labelledby="${id}"><h${level} id="${id}">${escapeHtml(block.heading ?? "")}</h${level}>${block.html}</nav>`;
    }
    case "intuition":
      return `<section>${heading}<div>${block.html}</div></section>`;
    case "spells":
      return `<section class="${p}-spells">${heading}${block.html}</section>`;
    case "papers":
    case "sources":
      return `<section>${heading}${block.html}</section>`;
  }
}

/** The HTML of `blocks`, in the order given. */
export function renderTermBlocks(blocks: readonly TermBlock[], view: TermBlockView): string {
  return blocks.map((block) => renderBlock(block, view)).join("");
}
