// A Term's entry as Markdown, for the "copy as Markdown" button. Pure text in, text out.
// Built at deploy time (so the page ships no Markdown logic for it) with Term links kept as
// `[[slug|label]]`; the browser turns them into real links once it knows the site's address.

export interface MarkdownTerm {
  slug: string;
  name: string;
  sectionTitle: string;
  short: string;
  /** Markdown, with `[[slug|text]]` Term links. */
  definition: string;
  intuition: string;
  /** LaTeX. */
  formula: string | undefined;
  /** One line per speaker. */
  heardInTheWild: string;
  avoid: string | undefined;
  connectsTo: { slug: string; name: string }[];
  papers: { title: string; year: number; url: string }[];
}

export interface MarkdownLabels {
  intuition: string;
  formula: string;
  heardInTheWild: string;
  avoid: string;
  connectsTo: string;
  papers: string;
  siteTitle: string;
}

const TERM_LINK = /\[\[([^\]|]+)(?:\|([^\]]*))?\]\]/g;

/** The Term's entry in one language, with the headings in `labels`. Term links stay as `[[slug|label]]`. */
export function termToMarkdown(term: MarkdownTerm, labels: MarkdownLabels): string {
  const blocks = [
    `# ${term.name}`,
    `*${term.sectionTitle}* · [[${term.slug}|${labels.siteTitle}]]`,
    `**${term.short}**`,
    term.definition.trim(),
    `## ${labels.intuition}\n\n${term.intuition.trim()}`,
  ];
  if (term.formula) blocks.push(`## ${labels.formula}\n\n$$\n${term.formula.trim()}\n$$`);
  const dialogue = term.heardInTheWild
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .join("\n\n");
  blocks.push(`## ${labels.heardInTheWild}\n\n${dialogue}`);
  if (term.avoid) blocks.push(`## ${labels.avoid}\n\n${term.avoid.trim()}`);
  if (term.connectsTo.length > 0) {
    blocks.push(`## ${labels.connectsTo}\n\n${term.connectsTo.map((other) => `- [[${other.slug}|${other.name}]]`).join("\n")}`);
  }
  if (term.papers.length > 0) {
    blocks.push(`## ${labels.papers}\n\n${term.papers.map((paper) => `- [${paper.title}](${paper.url}) (${paper.year})`).join("\n")}`);
  }
  return `${blocks.join("\n\n")}\n`;
}

/** Turns `[[slug|text]]` and `[[slug]]` into Markdown links to `href(slug)`. */
export function resolveTermLinks(markdown: string, href: (slug: string) => string): string {
  return markdown.replace(TERM_LINK, (_match, slug: string, text?: string) => {
    const target = slug.trim();
    return `[${text?.trim() || target}](${href(target)})`;
  });
}

/** Spells out every `[[slug]]` as `[[slug|Name]]`, so a Term link always carries its label. */
export function labelTermLinks(markdown: string, nameOf: (slug: string) => string): string {
  return markdown.replace(TERM_LINK, (_match, slug: string, text?: string) => {
    const target = slug.trim();
    return `[[${target}|${text?.trim() || nameOf(target)}]]`;
  });
}
