import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import katex from "katex";
import { parse as parseYaml } from "yaml";

export const LANGS = ["es", "en"] as const;
export type Lang = (typeof LANGS)[number];

export interface Section {
  slug: string;
  /** The Section's one name, in English on every language of the site (ADR 0004). */
  name: string;
}

/** One language's text for a Term. Prose fields are Markdown with `[[slug]]` / `[[slug|text]]` Term links. */
export interface TermContent {
  short: string;
  definition: string;
  intuition: string;
  heardInTheWild: string;
  avoid: string | undefined;
}

export interface Term {
  slug: string;
  name: string;
  section: string;
  papers: string[];
  formula: string | undefined;
  content: Record<Lang, TermContent>;
  /** Slugs of Terms sharing a Connection with this one, in dictionary order. */
  connectsTo: string[];
}

/** Undirected: `source` sorts before `target`. */
export interface Connection {
  source: string;
  target: string;
}

export interface Paper {
  slug: string;
  title: string;
  authors: string[];
  year: number;
  url: string;
  /** ISO date (YYYY-MM-DD) the Paper was added to the dictionary. */
  added: string;
  /** Slugs of the Terms that reference this Paper, in dictionary order. Derived, never stored. */
  terms: string[];
}

export interface Dictionary {
  sections: Section[];
  /** Ordered by Section, then by name. */
  terms: Term[];
  /** Ordered by date added, then title. */
  papers: Paper[];
  /** Derived from links in each Term's English full definition (ADR 0003). */
  connections: Connection[];
}

export interface ValidationError {
  file: string;
  message: string;
}

export type LoadResult =
  | { ok: true; dictionary: Dictionary }
  | { ok: false; errors: ValidationError[] };

const TERM_LINK = /\[\[([^\]|]+)(?:\|([^\]]*))?\]\]/g;

/** Every Term link in Markdown, in order of appearance: its slug, its custom text (if any) and its source text. */
function termLinkParts(markdown: string): { slug: string; text: string | undefined; source: string }[] {
  return [...markdown.matchAll(TERM_LINK)].map((m) => ({
    slug: m[1]!.trim(),
    text: m[2],
    source: m[0],
  }));
}

/** Term slugs linked from Markdown with `[[slug]]` or `[[slug|text]]`, in order of appearance. */
export function termLinks(markdown: string): string[] {
  return termLinkParts(markdown).map((link) => link.slug);
}

const BODY_HEADINGS = {
  Intuition: "intuition",
  "Heard in the wild": "heardInTheWild",
  Avoid: "avoid",
} as const;

/** Parses a Term's language file; returns undefined if its front matter isn't valid YAML (already reported). */
function parseTermFile(text: string, file: string, errors: Errors): TermContent | undefined {
  const match = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/.exec(text);
  const front = (match ? errors.parseYaml(file, match[1]!) : {}) as { short?: string } | undefined;
  if (front === undefined) return undefined;
  const body = match ? match[2]! : text;

  const [definition = "", ...rest] = body.split(/^## +/m);
  const parts: Record<string, string> = {};
  for (const chunk of rest) {
    const newline = chunk.indexOf("\n");
    const heading = (newline === -1 ? chunk : chunk.slice(0, newline)).trim();
    const key = BODY_HEADINGS[heading as keyof typeof BODY_HEADINGS];
    if (key) parts[key] = (newline === -1 ? "" : chunk.slice(newline)).trim();
  }

  return {
    short: front?.short?.trim() ?? "",
    definition: definition.trim(),
    intuition: parts.intuition ?? "",
    heardInTheWild: parts.heardInTheWild ?? "",
    avoid: parts.avoid || undefined,
  };
}

interface TermMeta {
  name: string;
  section: string;
  papers?: string[];
  formula?: string;
}

const LANG_NAMES: Record<Lang, string> = { es: "Spanish", en: "English" };

/** Collects every problem found while loading, so all of them are reported together. */
class Errors {
  readonly list: ValidationError[] = [];
  private readonly root: string;
  constructor(root: string) {
    this.root = root;
  }
  add(file: string, message: string) {
    this.list.push({ file, message });
  }
  /**
   * Reads `file` (relative to the content root) with line endings normalised to `\n`,
   * or records `missing` and returns undefined.
   */
  async read(file: string, missing: string): Promise<string | undefined> {
    try {
      return (await readFile(join(this.root, file), "utf8")).replaceAll("\r\n", "\n");
    } catch (e) {
      if (!isNotFound(e)) throw e;
      this.add(file, missing);
      return undefined;
    }
  }
  /** Parses YAML from `file`, or records why it's invalid and returns undefined. An empty document is `{}`. */
  parseYaml(file: string, text: string): unknown {
    try {
      return parseYaml(text) ?? {};
    } catch (e) {
      this.add(file, `Invalid YAML: ${(e as Error).message.split("\n")[0]}`);
      return undefined;
    }
  }
  /** Reads and parses a YAML file; undefined if it's missing or invalid (both recorded). */
  async readYaml(file: string, missing: string): Promise<unknown> {
    const text = await this.read(file, missing);
    return text === undefined ? undefined : this.parseYaml(file, text);
  }
}

function isNotFound(e: unknown): boolean {
  return (e as NodeJS.ErrnoException).code === "ENOENT";
}

export const SHORT_DEFINITION_LIMIT = 140;

const EMPTY_CONTENT: TermContent = {
  short: "",
  definition: "",
  intuition: "",
  heardInTheWild: "",
  avoid: undefined,
};

const REQUIRED_TEXT: [keyof TermContent, string][] = [
  ["short", "short definition"],
  ["definition", "full definition"],
  ["intuition", "Intuition"],
  ["heardInTheWild", "Heard in the wild"],
];

async function loadTerm(slug: string, errors: Errors): Promise<Term> {
  const metaFile = `terms/${slug}/meta.yaml`;
  const parsedMeta = await errors.readYaml(metaFile, "Missing meta.yaml for the Term");
  const meta = (parsedMeta ?? {}) as Partial<TermMeta>;
  if (parsedMeta !== undefined) {
    if (!meta.name) errors.add(metaFile, "Missing required field: name");
    if (!meta.section) errors.add(metaFile, "Missing required field: section");
    if (meta.formula !== undefined) {
      try {
        katex.renderToString(String(meta.formula), { throwOnError: true });
      } catch (e) {
        errors.add(metaFile, `Formula is not valid LaTeX: ${(e as Error).message}`);
      }
    }
  }

  const content = {} as Record<Lang, TermContent>;
  for (const lang of LANGS) {
    const file = `terms/${slug}/${lang}.mdx`;
    const text = await errors.read(file, `Missing ${LANG_NAMES[lang]} (${lang}) version of the Term`);
    const parsed = text === undefined ? undefined : parseTermFile(text, file, errors);
    content[lang] = parsed ?? EMPTY_CONTENT;
    if (parsed === undefined) continue;
    for (const [key, label] of REQUIRED_TEXT) {
      if (!content[lang][key]) errors.add(file, `Missing required field: ${label}`);
    }
    const shortLength = [...content[lang].short].length;
    if (shortLength > SHORT_DEFINITION_LIMIT) {
      errors.add(
        file,
        `Short definition is ${shortLength} characters; the limit is ${SHORT_DEFINITION_LIMIT}`,
      );
    }
  }

  return {
    slug,
    name: meta.name ?? slug,
    section: meta.section ?? "",
    papers: meta.papers ?? [],
    formula: meta.formula,
    content,
    connectsTo: [],
  };
}

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const SLUG_RULE = "use lowercase letters, digits and hyphens";
const PROSE_FIELDS = ["short", "definition", "intuition", "heardInTheWild", "avoid"] as const;

/** `sections` is undefined when sections.yaml is missing; that's already reported, so Sections go unchecked. */
function checkReferences(
  terms: Term[],
  sections: Section[] | undefined,
  papers: Paper[],
  errors: Errors,
) {
  const sectionSlugs = sections && new Set(sections.map((s) => s.slug));
  const termSlugs = new Set(terms.map((t) => t.slug));
  const termBySlug = new Map(terms.map((t) => [t.slug, t]));
  const paperSlugs = new Set(papers.map((p) => p.slug));
  const bySlug = [...terms].sort((a, b) => a.slug.localeCompare(b.slug));
  const nameOwners = new Map<string, string>();

  for (const term of bySlug) {
    const metaFile = `terms/${term.slug}/meta.yaml`;
    if (!SLUG.test(term.slug)) {
      errors.add(`terms/${term.slug}`, `Invalid slug "${term.slug}": ${SLUG_RULE}`);
    }
    const nameKey = term.name.trim().toLowerCase();
    const owner = nameOwners.get(nameKey);
    if (owner) {
      errors.add(metaFile, `Duplicate Term name "${term.name}" (also used by terms/${owner})`);
    } else {
      nameOwners.set(nameKey, term.slug);
    }
    if (sectionSlugs && term.section && !sectionSlugs.has(term.section)) {
      errors.add(metaFile, `Unknown Section "${term.section}"`);
    }
    for (const paper of term.papers) {
      if (!paperSlugs.has(paper)) errors.add(metaFile, `Unknown Paper "${paper}"`);
    }
    for (const lang of LANGS) {
      const file = `terms/${term.slug}/${lang}.mdx`;
      const text = PROSE_FIELDS.map((f) => term.content[lang][f] ?? "").join("\n");
      const links = termLinkParts(text);
      for (const slug of new Set(links.map((l) => l.slug))) {
        if (!termSlugs.has(slug)) errors.add(file, `Link to unknown Term "${slug}"`);
      }
      // ADR 0004: Spanish prose keeps Term names in English, so a link's visible text must too.
      if (lang !== "es") continue;
      const reported = new Set<string>();
      for (const { slug, text: linkText, source } of links) {
        const target = termBySlug.get(slug);
        if (!target || linkText === undefined || reported.has(source)) continue;
        if (linkText.toLowerCase().includes(target.name.trim().toLowerCase())) continue;
        reported.add(source);
        errors.add(
          file,
          `Link ${source} must contain the English name of the Term it links to: "${target.name}"`,
        );
      }
    }
  }
}

/** Directory entries sorted by name; a missing directory has none. */
async function listDir(dir: string) {
  try {
    const entries = await readdir(dir, { withFileTypes: true });
    return entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  } catch (e) {
    if (!isNotFound(e)) throw e;
    return [];
  }
}

/** Loads sections.yaml; undefined if it's missing or not YAML (already reported). */
async function loadSections(errors: Errors): Promise<Section[] | undefined> {
  const file = "sections.yaml";
  const raw = await errors.readYaml(file, "Missing sections.yaml");
  if (raw === undefined) return undefined;
  if (!Array.isArray(raw)) {
    errors.add(file, "sections.yaml must be a list of Sections");
    return undefined;
  }
  const sections: Section[] = [];
  const seen = new Set<string>();
  for (const entry of raw as Partial<Section>[]) {
    const slug = entry?.slug;
    if (!slug) {
      errors.add(file, "A Section is missing its slug");
      continue;
    }
    if (seen.has(slug)) {
      errors.add(file, `Duplicate Section "${slug}"`);
      continue;
    }
    seen.add(slug);
    if (!entry.name) errors.add(file, `Section "${slug}" is missing its name`);
    sections.push({ slug, name: entry.name ?? slug });
  }
  return sections;
}

const PAPER_FIELDS = ["title", "authors", "year", "url", "added"] as const;

/** Loads `papers/*.yaml`; a missing folder means no Papers yet. */
async function loadPapers(dir: string, terms: Term[], errors: Errors): Promise<Paper[]> {
  const files = (await listDir(join(dir, "papers")))
    .filter((e) => e.isFile() && e.name.endsWith(".yaml"))
    .map((e) => e.name);
  const papers: Paper[] = [];
  for (const name of files) {
    const slug = name.slice(0, -".yaml".length);
    const file = `papers/${name}`;
    const parsed = await errors.readYaml(file, "Missing Paper file");
    if (!SLUG.test(slug)) errors.add(file, `Invalid slug "${slug}": ${SLUG_RULE}`);
    if (parsed === undefined) continue;
    const raw = parsed as Partial<Record<(typeof PAPER_FIELDS)[number], unknown>>;
    for (const field of PAPER_FIELDS) {
      if (raw[field] === undefined || raw[field] === null || raw[field] === "") {
        errors.add(file, `Missing required field: ${field}`);
      }
    }
    const authors = raw.authors;
    if (authors !== undefined && !(Array.isArray(authors) && authors.every((a) => typeof a === "string"))) {
      errors.add(file, "authors must be a list of names");
    }
    if (raw.year !== undefined && !Number.isInteger(raw.year)) {
      errors.add(file, "year must be a whole number");
    }
    papers.push({
      slug,
      title: String(raw.title ?? slug),
      authors: Array.isArray(authors) ? authors.map(String) : [],
      year: Number(raw.year),
      url: String(raw.url ?? ""),
      added: String(raw.added ?? ""),
      terms: terms.filter((t) => t.papers.includes(slug)).map((t) => t.slug),
    });
  }
  return papers;
}

export async function loadDictionary(dir: string): Promise<LoadResult> {
  const errors = new Errors(dir);
  const loadedSections = await loadSections(errors);
  const sections = loadedSections ?? [];

  const slugs = (await listDir(join(dir, "terms"))).filter((e) => e.isDirectory()).map((e) => e.name);
  // One at a time, so errors come out in a stable order.
  const terms: Term[] = [];
  for (const slug of slugs) terms.push(await loadTerm(slug, errors));

  const sectionIndex = new Map(sections.map((s, i) => [s.slug, i]));
  terms.sort(
    (a, b) =>
      sectionIndex.get(a.section)! - sectionIndex.get(b.section)! || a.name.localeCompare(b.name),
  );

  const connections = new Map<string, Connection>();
  for (const term of terms) {
    for (const other of termLinks(term.content.en.definition)) {
      if (other === term.slug) continue;
      const [source, target] = [term.slug, other].sort() as [string, string];
      connections.set(`${source} ${target}`, { source, target });
    }
  }
  const neighbours = new Map(terms.map((t) => [t.slug, new Set<string>()]));
  for (const { source, target } of connections.values()) {
    neighbours.get(source)?.add(target);
    neighbours.get(target)?.add(source);
  }
  for (const term of terms) {
    const mine = neighbours.get(term.slug)!;
    term.connectsTo = terms.filter((t) => mine.has(t.slug)).map((t) => t.slug);
  }

  const papers = await loadPapers(dir, terms, errors);
  papers.sort((a, b) => a.added.localeCompare(b.added) || a.title.localeCompare(b.title));

  checkReferences(terms, loadedSections, papers, errors);

  if (errors.list.length > 0) return { ok: false, errors: errors.list };
  return {
    ok: true,
    dictionary: {
      sections,
      terms,
      papers,
      connections: [...connections.values()].sort(
        (a, b) => a.source.localeCompare(b.source) || a.target.localeCompare(b.target),
      ),
    },
  };
}
