// Build-time search index: one list of terms per language (`/data/search/<lang>.json`).
// The client searches it with `src/search/match.ts`; it never sees the content files.
import type { Dictionary, Lang, Term } from "../content/index.ts";
import type { SearchRecord } from "../search/match.ts";
import { renderProse } from "./prose.ts";

const ENTITIES: Record<string, string> = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'" };

/** A Term's Markdown prose as plain text: Term links keep their label, formatting and tags are dropped. */
export function plainText(markdown: string, termsBySlug: ReadonlyMap<string, Term>): string {
  return renderProse(markdown, termsBySlug)
    .replace(/<\/(?:p|li|h\d|blockquote|tr)>|<br\s*\/?>/g, " ")
    .replace(/<[^>]+>/g, "")
    .replace(/&(?:amp|lt|gt|quot|#39);/g, (entity) => ENTITIES[entity] ?? entity)
    .replace(/\s+/g, " ")
    .trim();
}

/** One record per Term, in dictionary order, with the name and the short and full definition in `lang`. */
export function buildSearchIndex(dictionary: Pick<Dictionary, "terms">, lang: Lang): SearchRecord[] {
  const termsBySlug = new Map(dictionary.terms.map((term) => [term.slug, term]));
  return dictionary.terms.map((term) => {
    const { short, definition } = term.content[lang];
    return { slug: term.slug, name: term.name, text: `${short} ${plainText(definition, termsBySlug)}` };
  });
}
