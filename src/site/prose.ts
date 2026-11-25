import katex from "katex";
import { marked } from "marked";
import type { Term } from "../content/index.ts";
import { replaceTermLinks } from "../content/links.ts";

function escapeHtml(text: string): string {
  return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
}

/** Where a `[[slug]]` link points; the list of Terms uses in-page anchors, the panel uses `?term=` URLs. */
export type TermHref = (slug: string) => string;

const anchorHref: TermHref = (slug) => `#${slug}`;

function linkTerms(markdown: string, termsBySlug: ReadonlyMap<string, Term>, href: TermHref): string {
  return replaceTermLinks(markdown, ({ slug, text }) => {
    const label = text?.trim() || termsBySlug.get(slug)?.name || slug;
    return `<a href="${escapeHtml(href(slug))}" data-term="${escapeHtml(slug)}">${escapeHtml(label)}</a>`;
  });
}

/**
 * Renders a Term's Markdown prose to HTML. `[[slug]]` / `[[slug|text]]` become links to that
 * Term (in-page `#slug` anchors by default), so they work under any base path.
 */
export function renderProse(markdown: string, termsBySlug: ReadonlyMap<string, Term>, href: TermHref = anchorHref): string {
  return marked.parse(linkTerms(markdown, termsBySlug, href), { async: false });
}

/** Renders a "Heard in the wild" dialogue: one paragraph per line, so each speaker keeps their own line. */
export function renderDialogue(markdown: string, termsBySlug: ReadonlyMap<string, Term>, href: TermHref = anchorHref): string {
  return markdown
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => `<p>${marked.parseInline(linkTerms(line, termsBySlug, href), { async: false })}</p>`)
    .join("");
}

/** Renders LaTeX to HTML (with MathML for screen readers) at build time; no client-side maths. */
export function renderFormula(latex: string): string {
  return katex.renderToString(latex, { displayMode: true, throwOnError: true });
}
