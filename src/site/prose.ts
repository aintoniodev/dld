import katex from "katex";
import { marked } from "marked";
import type { Term } from "../content/index.ts";
import { escapeHtml } from "./escape.ts";

const TERM_LINK = /\[\[([^\]|]+)(?:\|([^\]]*))?\]\]/g;

/** Where a `[[slug]]` link points; the list of Terms uses in-page anchors, the panel uses `?term=` URLs. */
export type TermHref = (slug: string) => string;

const anchorHref: TermHref = (slug) => `#${slug}`;

function linkTerms(markdown: string, termsBySlug: ReadonlyMap<string, Term>, href: TermHref): string {
  return markdown.replace(TERM_LINK, (_match, slug: string, text?: string) => {
    const target = slug.trim();
    const label = text?.trim() || termsBySlug.get(target)?.name || target;
    return `<a href="${escapeHtml(href(target))}" data-term="${escapeHtml(target)}">${escapeHtml(label)}</a>`;
  });
}

/**
 * Renders a Term's Markdown prose to HTML. `[[slug]]` / `[[slug|text]]` become links to that
 * Term (in-page `#slug` anchors by default), so they work under any base path.
 */
export function renderProse(markdown: string, termsBySlug: ReadonlyMap<string, Term>, href: TermHref = anchorHref): string {
  return marked.parse(linkTerms(markdown, termsBySlug, href), { async: false });
}

/** A dialogue line starts with its speaker, e.g. `— A: `. */
const SPEAKER = /^— [A-Z]: /;

/**
 * Renders a "Heard in the wild" dialogue: one paragraph per line, in reading order, so each speaker keeps their own
 * line. The speaker's label is wrapped so a view can restyle it (the panel's chat bubbles hide it) without losing it.
 */
export function renderDialogue(markdown: string, termsBySlug: ReadonlyMap<string, Term>, href: TermHref = anchorHref): string {
  return markdown
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const speaker = SPEAKER.exec(line)?.[0];
      const spoken = speaker ? line.slice(speaker.length) : line;
      const html = marked.parseInline(linkTerms(spoken, termsBySlug, href), { async: false });
      return `<p>${speaker ? `<span class="dialogue-speaker">${speaker}</span>` : ""}${html}</p>`;
    })
    .join("");
}

/** Renders LaTeX to HTML (with MathML for screen readers) at build time; no client-side maths. */
export function renderFormula(latex: string): string {
  return katex.renderToString(latex, { displayMode: true, throwOnError: true });
}
