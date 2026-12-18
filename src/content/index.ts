import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import katex from "katex";
import { parse as parseYaml } from "yaml";
import { parseTermLinks, termLinks } from "./links.ts";

import { LANGS, type Lang } from "./langs.ts";

export { LANGS, type Lang };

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
  /** The test or observable that turns the Term into an acceptance criterion; plain prose, no links. */
  check: string | undefined;
  avoid: string | undefined;
  /** Vague words this language's text replaces, as a user would say them. */
  replaces: string[];
}

/** A source that is not a research publication: a standard, documentation, a design system, an encyclopedia page, a book. */
export interface Source {
  title: string;
  /** An http or https URL. */
  url: string;
}

export interface Term {
  slug: string;
  name: string;
  section: string;
  papers: string[];
  /** Sources that are not Papers, in the order written. */
  sources: Source[];
  formula: string | undefined;
  content: Record<Lang, TermContent>;
  /** Slugs of Terms sharing a Connection with this one, in dictionary order. */
  connectsTo: string[];
  /** Slugs of the Spells that cast or consider this Term, in dictionary order. Derived, never stored. */
  spells: string[];
}

/** A named problem, the vague words used for it, and the Terms cast together to solve it. */
export interface Spell {
  slug: string;
  /** English, sentence case. */
  name: string;
  problem: Record<Lang, string>;
  /** The user's own words, verbatim, in any language. */
  vague: string[];
  /** Cast together; at least two. */
  terms: string[];
  alsoConsidered: string[];
  /** ISO date (YYYY-MM-DD) the Spell was cast. */
  cast: string;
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
  /** Ordered by date cast, then name. */
  spells: Spell[];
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

const BODY_HEADINGS = {
  Intuition: "intuition",
  "Heard in the wild": "heardInTheWild",
  Check: "check",
  Avoid: "avoid",
} as const;

/** Parses a Term's language file; returns undefined if its front matter isn't valid YAML (already reported). */
function parseTermFile(text: string, file: string, errors: Errors): TermContent | undefined {
  const match = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/.exec(text);
  const front = (match ? errors.parseYaml(file, match[1]!) : {}) as { short?: string; replaces?: unknown } | undefined;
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
    check: parts.check || undefined,
    avoid: parts.avoid || undefined,
    replaces: parseReplaces(front?.replaces, file, errors),
  };
}

export const CHECK_WORD_LIMIT = 60;

/** The `replaces:` list of a language file: optional non-empty strings, kept literal (no length or count cap). */
function parseReplaces(value: unknown, file: string, errors: Errors): string[] {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value) || !value.every((item) => typeof item === "string" && item.trim() !== "")) {
    errors.add(file, "replaces must be a list of non-empty strings");
    return [];
  }
  const words = (value as string[]).map((item) => item.trim());
  return words;
}

interface TermMeta {
  name: string;
  section: string;
  papers?: string[];
  sources?: unknown;
  formula?: string;
}

/** The `sources:` list of a `meta.yaml`: optional `{title, url}` entries, each url http(s) and used once. */
function parseSources(value: unknown, file: string, errors: Errors): Source[] {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) {
    errors.add(file, "sources must be a list of entries with a title and a url");
    return [];
  }
  const sources: Source[] = [];
  const seen = new Set<string>();
  value.forEach((item: unknown, index) => {
    const label = `Source ${index + 1}`;
    if (typeof item !== "object" || item === null || Array.isArray(item)) {
      errors.add(file, `${label} must have a title and a url`);
      return;
    }
    const { title, url } = item as Record<string, unknown>;
    const validTitle = typeof title === "string" && title.trim() !== "";
    if (!validTitle) errors.add(file, `${label} needs a non-empty title`);
    if (typeof url !== "string" || url.trim() === "") {
      errors.add(file, `${label} needs a url`);
      return;
    }
    const trimmed = url.trim();
    if (!isHttpUrl(trimmed)) {
      errors.add(file, `Source url "${trimmed}" must be an http or https URL`);
      return;
    }
    if (seen.has(trimmed)) {
      errors.add(file, `Duplicate source url "${trimmed}"`);
      return;
    }
    seen.add(trimmed);
    if (validTitle) sources.push({ title: title.trim(), url: trimmed });
  });
  return sources;
}

function isHttpUrl(text: string): boolean {
  try {
    const { protocol } = new URL(text);
    return protocol === "http:" || protocol === "https:";
  } catch {
    return false;
  }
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
  check: undefined,
  avoid: undefined,
  replaces: [],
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

  const sources = parsedMeta === undefined ? [] : parseSources(meta.sources, metaFile, errors);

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
    const check = content[lang].check;
    if (check !== undefined) {
      if (parseTermLinks(check).length > 0) errors.add(file, "Check must not contain Term links");
      // The 60-word limit is stated for English; Spanish runs 10–20% longer.
      const limit = lang === "en" ? CHECK_WORD_LIMIT : Math.ceil(CHECK_WORD_LIMIT * 1.3);
      const words = check.split(/\s+/).filter(Boolean).length;
      if (words > limit) errors.add(file, `Check is ${words} words; the limit is ${limit}`);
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
    sources,
    formula: meta.formula,
    content,
    connectsTo: [],
    spells: [],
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
      const links = parseTermLinks(text);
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

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function isRealDate(text: string): boolean {
  if (!ISO_DATE.test(text)) return false;
  const date = new Date(`${text}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(text);
}

function isStringList(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === "string" && item.trim() !== "");
}

/** Loads `spells/*.yaml`; a missing folder means no Spells yet. Checks everything but that Terms exist (see `checkSpells`). */
async function loadSpells(dir: string, errors: Errors): Promise<Spell[]> {
  const files = (await listDir(join(dir, "spells")))
    .filter((e) => e.isFile() && e.name.endsWith(".yaml"))
    .map((e) => e.name);
  const spells: Spell[] = [];
  for (const name of files) {
    const slug = name.slice(0, -".yaml".length);
    const file = `spells/${name}`;
    const parsed = await errors.readYaml(file, "Missing Spell file");
    if (!SLUG.test(slug)) errors.add(file, `Invalid slug "${slug}": ${SLUG_RULE}`);
    if (parsed === undefined) continue;
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
      errors.add(file, "A Spell file must be a YAML mapping");
      continue;
    }
    const raw = parsed as Record<string, unknown>;

    const spellName = typeof raw["name"] === "string" ? raw["name"].trim() : "";
    if (!spellName) errors.add(file, "Missing required field: name");

    const problem = {} as Record<Lang, string>;
    const rawProblem = raw["problem"];
    if (typeof rawProblem !== "object" || rawProblem === null || Array.isArray(rawProblem)) {
      errors.add(file, "Missing required field: problem (one sentence per language: en, es)");
    }
    for (const lang of LANGS) {
      const text = (rawProblem as Record<string, unknown> | undefined)?.[lang];
      problem[lang] = typeof text === "string" ? text.trim() : "";
      if (rawProblem && typeof rawProblem === "object" && !problem[lang]) {
        errors.add(file, `Missing required field: problem.${lang}`);
      }
    }

    let vague: string[] = [];
    if (raw["vague"] === undefined || raw["vague"] === null) {
      errors.add(file, "Missing required field: vague");
    } else if (!isStringList(raw["vague"]) || raw["vague"].length === 0) {
      errors.add(file, "vague must be a non-empty list of the user's own words");
    } else {
      vague = raw["vague"].map((word) => word.trim());
    }

    let terms: string[] = [];
    if (raw["terms"] === undefined || raw["terms"] === null) {
      errors.add(file, "Missing required field: terms");
    } else if (!isStringList(raw["terms"])) {
      errors.add(file, "terms must be a list of Term slugs");
    } else {
      terms = raw["terms"].map((slug) => slug.trim());
      if (terms.length < 2) errors.add(file, "A Spell casts at least 2 Terms together");
    }

    let alsoConsidered: string[] = [];
    if (raw["alsoConsidered"] !== undefined && raw["alsoConsidered"] !== null) {
      if (!isStringList(raw["alsoConsidered"])) errors.add(file, "alsoConsidered must be a list of Term slugs");
      else alsoConsidered = raw["alsoConsidered"].map((slug) => slug.trim());
    }

    const rawCast = raw["cast"];
    const cast = rawCast instanceof Date ? rawCast.toISOString().slice(0, 10) : typeof rawCast === "string" ? rawCast.trim() : "";
    if (rawCast === undefined || rawCast === null || rawCast === "") errors.add(file, "Missing required field: cast");
    else if (!isRealDate(cast)) errors.add(file, `cast must be a date as YYYY-MM-DD, not "${String(rawCast)}"`);

    spells.push({ slug, name: spellName || slug, problem, vague, terms, alsoConsidered, cast });
  }
  return spells;
}

/** Checks Spells against the Terms and sets each Term's `spells`; Check is required on every Term a Spell lists. */
function checkSpells(spells: Spell[], terms: Term[], errors: Errors) {
  const termBySlug = new Map(terms.map((t) => [t.slug, t]));
  const nameOwners = new Map<string, string>();
  for (const spell of [...spells].sort((a, b) => a.slug.localeCompare(b.slug))) {
    const file = `spells/${spell.slug}.yaml`;
    const nameKey = spell.name.trim().toLowerCase();
    const owner = nameOwners.get(nameKey);
    if (owner) errors.add(file, `Duplicate Spell name "${spell.name}" (also used by spells/${owner}.yaml)`);
    else nameOwners.set(nameKey, spell.slug);

    for (const [field, slugs] of [["terms", spell.terms], ["alsoConsidered", spell.alsoConsidered]] as const) {
      const seen = new Set<string>();
      for (const slug of slugs) {
        if (seen.has(slug)) errors.add(file, `${field} lists "${slug}" twice`);
        seen.add(slug);
        if (!termBySlug.has(slug)) errors.add(file, `Unknown Term "${slug}" in ${field}`);
      }
    }
    for (const slug of spell.alsoConsidered) {
      if (spell.terms.includes(slug)) errors.add(file, `Term "${slug}" is in both terms and alsoConsidered`);
    }

    for (const slug of new Set([...spell.terms, ...spell.alsoConsidered])) {
      const term = termBySlug.get(slug);
      if (!term) continue;
      if (!term.spells.includes(spell.slug)) term.spells.push(spell.slug);
      for (const lang of LANGS) {
        // A file that is missing or unreadable is already reported; don't pile a second error on it.
        if (term.content[lang] !== EMPTY_CONTENT && term.content[lang].check === undefined) {
          errors.add(
            `terms/${slug}/${lang}.mdx`,
            `Missing Check: required because the Term is listed in the Spell "${spell.slug}"`,
          );
        }
      }
    }
  }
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

  const spells = await loadSpells(dir, errors);
  checkSpells(spells, terms, errors);
  spells.sort((a, b) => a.cast.localeCompare(b.cast) || a.name.localeCompare(b.name));
  const spellOrder = new Map(spells.map((spell, i) => [spell.slug, i]));
  for (const term of terms) term.spells.sort((a, b) => spellOrder.get(a)! - spellOrder.get(b)!);

  if (errors.list.length > 0) return { ok: false, errors: errors.list };
  return {
    ok: true,
    dictionary: {
      sections,
      terms,
      papers,
      spells,
      connections: [...connections.values()].sort(
        (a, b) => a.source.localeCompare(b.source) || a.target.localeCompare(b.target),
      ),
    },
  };
}
