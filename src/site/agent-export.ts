// The export for coding agents, built at deploy time: `/llms.txt` (llmstxt.org) and `/data/terms.json`.
// Pure: the routes pass in where pages live, so the base path is respected without importing Astro here.
import type { Embeddings } from "../content/embeddings.ts";
import { topNeighbours } from "../content/embeddings.ts";
import type { Dictionary, Lang, Paper, Source, Term } from "../content/index.ts";
import { LANGS } from "../content/index.ts";
import { resolveTermLinks } from "../graph/markdown.ts";

export const SIMILAR_COUNT = 5;

export interface ExportContext {
  /** Absolute URL of a Term's page in `lang`, under the base path. */
  termUrl(lang: Lang, slug: string): string;
  /** Absolute URL of `/data/terms.json`. */
  dataUrl: string;
  /** Absolute URL of the dictionary's home page. */
  homeUrl: string;
}

export interface ExportedLanguage {
  short: string;
  /** Markdown; Term links are resolved to the Term pages in this language. */
  definition: string;
  intuition: string;
  check: string | null;
  replaces: string[];
}

/** A Paper of a Term, resolved from its slug. */
export interface ExportedPaper {
  slug: string;
  title: string;
  authors: string[];
  year: number;
  url: string;
}

export interface ExportedTerm {
  slug: string;
  name: string;
  section: string;
  papers: ExportedPaper[];
  /** Sources that are not Papers: standards, documentation, books. */
  sources: Source[];
  connections: string[];
  spells: string[];
  similar: { slug: string; score: number }[];
  url: Record<Lang, string>;
  en: ExportedLanguage;
  es: ExportedLanguage;
}

export interface ExportedSpell {
  slug: string;
  name: string;
  problem: Record<Lang, string>;
  vague: string[];
  terms: string[];
  alsoConsidered: string[];
  cast: string;
}

export interface TermsExport {
  sections: { slug: string; name: string }[];
  terms: ExportedTerm[];
  spells: ExportedSpell[];
}

const SUMMARY =
  "The vocabulary of terms of art for coding agents: deep learning at the core, plus statistics, search, vision and visualization. Each Term has a short definition, an acceptance Check and the vague words it replaces; each Spell lists the Terms that solve one problem together.";

function exportLanguage(term: Term, lang: Lang, ctx: ExportContext): ExportedLanguage {
  const { short, definition, intuition, check, replaces } = term.content[lang];
  const resolve = (markdown: string) => resolveTermLinks(markdown, (slug) => ctx.termUrl(lang, slug));
  return { short, definition: resolve(definition), intuition, check: check ?? null, replaces };
}

function resolvePapers(term: Term, papersBySlug: ReadonlyMap<string, Paper>): ExportedPaper[] {
  return term.papers.flatMap((slug) => {
    const paper = papersBySlug.get(slug);
    return paper ? [{ slug, title: paper.title, authors: paper.authors, year: paper.year, url: paper.url }] : [];
  });
}

/** `/data/terms.json`: every Term and Spell, with both languages. `embeddings` may be missing, then `similar` is empty. */
export function buildTermsExport(dictionary: Dictionary, embeddings: Embeddings | undefined, ctx: ExportContext): TermsExport {
  const known = new Set(dictionary.terms.map((term) => term.slug));
  const papersBySlug = new Map(dictionary.papers.map((paper) => [paper.slug, paper]));
  const terms = dictionary.terms.map((term): ExportedTerm => {
    const similar = embeddings
      ? topNeighbours(embeddings, term.slug, Object.keys(embeddings.terms).length)
          .filter((n) => known.has(n.slug))
          .slice(0, SIMILAR_COUNT)
          .map((n) => ({ slug: n.slug, score: Math.round(n.score * 1000) / 1000 }))
      : [];
    return {
      slug: term.slug,
      name: term.name,
      section: term.section,
      papers: resolvePapers(term, papersBySlug),
      sources: term.sources,
      connections: term.connectsTo,
      spells: term.spells,
      similar,
      url: Object.fromEntries(LANGS.map((lang) => [lang, ctx.termUrl(lang, term.slug)])) as Record<Lang, string>,
      en: exportLanguage(term, "en", ctx),
      es: exportLanguage(term, "es", ctx),
    };
  });
  return {
    sections: dictionary.sections.map(({ slug, name }) => ({ slug, name })),
    terms,
    spells: dictionary.spells.map(({ slug, name, problem, vague, terms: cast, alsoConsidered, cast: date }) => ({
      slug,
      name,
      problem,
      vague,
      terms: cast,
      alsoConsidered,
      cast: date,
    })),
  };
}

/** `/llms.txt`: llmstxt.org format. Terms by Section (empty Sections left out), then the Spells. Links go to the English pages. */
export function buildLlmsTxt(dictionary: Dictionary, ctx: ExportContext): string {
  const lines = ["# Words for the Singularity", "", `> ${SUMMARY}`, ""];
  lines.push(
    "Term names are English. Each entry gives the short definition; the lines under it list the vague words the Term replaces, as people actually say them, and the Papers and other sources it rests on. Full definitions and the Check of each Term are in the JSON linked at the end.",
    "",
  );
  const nameOf = new Map(dictionary.terms.map((term) => [term.slug, term.name]));
  const papersBySlug = new Map(dictionary.papers.map((paper) => [paper.slug, paper]));
  for (const section of dictionary.sections) {
    const terms = dictionary.terms.filter((term) => term.section === section.slug);
    if (terms.length === 0) continue;
    lines.push(`## ${section.name}`, "");
    for (const term of terms) {
      lines.push(`- [${term.name}](${ctx.termUrl("en", term.slug)}): ${term.content.en.short}`);
      const { replaces } = term.content.en;
      if (replaces.length > 0) lines.push(`  Vague words: ${replaces.join("; ")}`);
      const sources = [
        ...resolvePapers(term, papersBySlug).map((paper) => `${paper.title} (${paper.year}) <${paper.url}>`),
        ...term.sources.map((source) => `${source.title} <${source.url}>`),
      ];
      if (sources.length > 0) lines.push(`  Sources: ${sources.join("; ")}`);
    }
    lines.push("");
  }
  if (dictionary.spells.length > 0) {
    lines.push("## Spells", "");
    for (const spell of dictionary.spells) {
      const cast = spell.terms.map((slug) => `[${nameOf.get(slug) ?? slug}](${ctx.termUrl("en", slug)})`);
      lines.push(`- ${spell.name}: ${spell.problem.en} -> ${cast.join(", ")}`);
      if (spell.vague.length > 0) lines.push(`  Vague words: ${spell.vague.join("; ")}`);
    }
    lines.push("");
  }
  lines.push("## Optional", "", `- [All Terms and Spells as JSON](${ctx.dataUrl}): both languages, Checks, similar Terms`, `- [The dictionary](${ctx.homeUrl}): browse the graph`, "");
  return lines.join("\n");
}
