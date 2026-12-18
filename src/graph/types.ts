// The JSON the page's graph reads (`/data/<lang>.json`, the index) and each Term's panel content
// (`/data/<lang>/terms/<slug>.json`, fetched when the Term is opened). Built at deploy time by
// `src/site/graph-data.ts`; the client only ever sees these shapes, never the content files.
import type { UiStrings } from "../site/i18n.ts";
import type { TermBlock } from "../site/term-blocks.ts";

export interface GraphNode {
  slug: string;
  name: string;
  section: string;
  /** Number of Connections; sizes the node. */
  degree: number;
  /** The Term's own page (`/terms/<slug>/`), as a path under the base. */
  pageHref: string;
}

/** Undirected; `source` sorts before `target`. */
export interface GraphConnection {
  source: string;
  target: string;
}

/** A Term in one language. Prose and formula fields are HTML rendered at build time. */
export interface PanelTerm {
  slug: string;
  name: string;
  section: string;
  sectionName: string;
  /** The Term's own page (`/terms/<slug>/`), as a path under the base. Share and copy use it. */
  pageHref: string;
  short: string;
  definitionHtml: string;
  intuitionHtml: string;
  formulaHtml: string | undefined;
  heardHtml: string;
  avoidHtml: string | undefined;
  connectsTo: { slug: string; name: string; href: string }[];
  papers: { slug: string; title: string; year: number; href: string }[];
  /** The Term's blocks in the shared order (`site/term-blocks.ts`); the panel renders these. The `*Html` fields above stay for older readers of the JSON. */
  blocks: TermBlock[];
  /** The whole Term as Markdown, for "copy as Markdown". Term links are still `[[slug|label]]` (see `markdown.ts`). */
  markdown: string;
}

export interface GraphData {
  lang: string;
  ui: UiStrings;
  /** Section slugs in dictionary order. */
  sections: string[];
  /** Section slug → Section name, for the legend and panel bars without fetching every Term. */
  sectionNames: Record<string, string>;
  /** Term slugs in browsing order: Section order, then Term order. */
  order: string[];
  nodes: GraphNode[];
  connections: GraphConnection[];
  /** Where a Term's panel JSON lives: `<termBase><slug>.json`. */
  termBase: string;
}
