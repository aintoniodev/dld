// The `[[slug]]` / `[[slug|text]]` Term link syntax: the one place it is parsed. It is pure (no Node imports), so the
// build, the validator and the browser bundle can all use it. Prose rendering, Connection extraction and
// validation go through here, so changing the syntax cannot leave them disagreeing.

/** One Term link found in Markdown. */
export interface TermLink {
  /** The linked Term's slug, trimmed. */
  slug: string;
  /** The link's custom text as written (`[[slug|text]]`), or undefined for a bare `[[slug]]`. */
  text: string | undefined;
  /** The link exactly as written in the source, brackets included. */
  source: string;
  /** Where the link starts in the Markdown. */
  index: number;
}

const TERM_LINK = /\[\[([^\]|]+)(?:\|([^\]]*))?\]\]/g;

function termLink(source: string, slug: string, text: string | undefined, index: number): TermLink {
  return { slug: slug.trim(), text, source, index };
}

/** Every Term link in Markdown, in order of appearance. */
export function parseTermLinks(markdown: string): TermLink[] {
  return [...markdown.matchAll(TERM_LINK)].map((m) => termLink(m[0], m[1]!, m[2], m.index));
}

/** Term slugs linked from Markdown with `[[slug]]` or `[[slug|text]]`, in order of appearance. */
export function termLinks(markdown: string): string[] {
  return parseTermLinks(markdown).map((link) => link.slug);
}

/** Replaces every Term link in Markdown with whatever `replace` returns for it. */
export function replaceTermLinks(markdown: string, replace: (link: TermLink) => string): string {
  return markdown.replace(TERM_LINK, (...args) => {
    const [source, slug, text] = args as [string, string, string | undefined];
    return replace(termLink(source, slug, text, args[3] as number));
  });
}
