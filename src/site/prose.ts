import katex from "katex";
import { marked } from "marked";
import type { Term } from "../content/index.ts";

const TERM_LINK = /\[\[([^\]|]+)(?:\|([^\]]*))?\]\]/g;

function escapeHtml(text: string): string {
  return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
}

/**
 * Renders a Term's Markdown prose to HTML. `[[slug]]` / `[[slug|text]]` become in-page links
 * to that Term's entry (`#slug`), so they work under any base path.
 */
export function renderProse(markdown: string, termsBySlug: ReadonlyMap<string, Term>): string {
  const linked = markdown.replace(TERM_LINK, (_match, slug: string, text?: string) => {
    const target = slug.trim();
    const label = text?.trim() || termsBySlug.get(target)?.name || target;
    return `<a href="#${escapeHtml(target)}">${escapeHtml(label)}</a>`;
  });
  return marked.parse(linked, { async: false });
}

/** Renders LaTeX to HTML (with MathML for screen readers) at build time; no client-side maths. */
export function renderFormula(latex: string): string {
  return katex.renderToString(latex, { displayMode: true, throwOnError: true });
}
