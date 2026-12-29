import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { loadDictionary, type Dictionary } from "../src/content/index.ts";

const VALID = join(import.meta.dirname, "fixtures/valid");

async function loadValid(): Promise<Dictionary> {
  const result = await loadDictionary(VALID);
  if (!result.ok) throw new Error(JSON.stringify(result.errors, null, 2));
  return result.dictionary;
}

describe("a valid content directory", () => {
  it("loads Sections in file order, each with one English name", async () => {
    const d = await loadValid();
    expect(d.sections).toEqual([
      { slug: "fundamentals", name: "Fundamentals" },
      { slug: "regularization", name: "Regularization" },
      { slug: "attention-transformers", name: "Attention & Transformers" },
    ]);
  });

  it("loads Terms ordered by Section, with metadata and both languages", async () => {
    const d = await loadValid();
    expect(d.terms.map((t) => t.slug)).toEqual(["softmax", "dropout", "attention"]);

    const attention = d.terms[2]!;
    expect(attention).toMatchObject({
      name: "Attention",
      section: "attention-transformers",
      papers: ["attention-is-all-you-need"],
      formula: "\\mathrm{softmax}\\left(\\frac{QK^\\top}{\\sqrt{d_k}}\\right)V",
    });
    expect(attention.content.en).toEqual({
      short: "Weights each input by its relevance to the current one.",
      definition: "Attention scores inputs and mixes them using [[softmax]] weights.",
      intuition: "Like skimming a page for the words that matter.",
      heardInTheWild: "— A: Is attention the bottleneck here?\n— B: Sure.",
      check: "Shuffle the inputs; the output must change.",
      avoid: undefined,
      replaces: [],
    });
    expect(attention.content.es.short).toBe(
      "Pondera cada entrada según su relevancia para la actual.",
    );

    const dropout = d.terms[1]!;
    expect(dropout.formula).toBeUndefined();
    expect(dropout.papers).toEqual([]);
    expect(dropout.sources).toEqual([]);
    expect(d.terms[0]!.sources).toEqual([
      { title: "Softmax function", url: "https://en.wikipedia.org/wiki/Softmax_function" },
      { title: "PyTorch documentation, torch.nn.Softmax", url: "https://docs.pytorch.org/docs/stable/generated/torch.nn.Softmax.html" },
    ]);
    expect(dropout.content.en.avoid).toBe('Calling it "dropout regularisation layer".');
  });

  it("loads Papers with the Terms that reference them, in dictionary order", async () => {
    const d = await loadValid();
    expect(d.papers).toEqual([
      {
        slug: "attention-is-all-you-need",
        title: "Attention Is All You Need",
        authors: ["Ashish Vaswani", "Noam Shazeer"],
        year: 2017,
        url: "https://arxiv.org/abs/1706.03762",
        added: "2026-11-20",
        terms: ["softmax", "attention"],
      },
    ]);
  });

  it("derives undirected, deduplicated Connections from English links only", async () => {
    const d = await loadValid();
    // attention→softmax and softmax→attention collapse into one Connection.
    // dropout links to softmax only in Spanish, so it has no Connection.
    expect(d.connections).toEqual([{ source: "attention", target: "softmax" }]);
  });

  it("exposes each Term's connected Terms", async () => {
    const d = await loadValid();
    const bySlug = Object.fromEntries(d.terms.map((t) => [t.slug, t.connectsTo]));
    expect(bySlug).toEqual({ softmax: ["attention"], dropout: [], attention: ["softmax"] });
  });
});

describe("an invalid content directory", () => {
  let dir: string;

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  /** Copies the valid fixture, applies `mutate`, and returns the errors. */
  async function errorsAfter(mutate: (dir: string) => Promise<void>) {
    dir = await mkdtemp(join(tmpdir(), "singularity-content-"));
    await cp(VALID, dir, { recursive: true });
    await mutate(dir);
    const result = await loadDictionary(dir);
    if (result.ok) throw new Error("expected validation errors, got a Dictionary");
    return result.errors;
  }

  async function edit(file: string, change: (text: string) => string) {
    const path = join(dir, file);
    await writeFile(path, change(await readFile(path, "utf8")));
  }

  it("reports a Term missing one of its languages", async () => {
    const errors = await errorsAfter((d) => rm(join(d, "terms/dropout/es.mdx")));
    expect(errors).toEqual([
      { file: "terms/dropout/es.mdx", message: "Missing Spanish (es) version of the Term" },
    ]);
  });

  it.each([
    {
      field: "short definition",
      file: "terms/dropout/en.mdx",
      change: (t: string) => t.replace(/^short: .*\n/m, ""),
    },
    {
      field: "full definition",
      file: "terms/dropout/en.mdx",
      change: (t: string) => t.replace(/^Dropout zeroes.*\n/m, ""),
    },
    {
      field: "Intuition",
      file: "terms/dropout/es.mdx",
      change: (t: string) => t.replace(/## Intuition\n\n.*\n\n/, ""),
    },
    {
      field: "Heard in the wild",
      file: "terms/dropout/es.mdx",
      change: (t: string) => t.replace(/## Heard in the wild\n\n— A: .*\n— B: .*\n\n/, ""),
    },
    { field: "name", file: "terms/dropout/meta.yaml", change: () => "section: regularization\n" },
    { field: "section", file: "terms/dropout/meta.yaml", change: () => "name: Dropout\n" },
  ])("reports a Term missing its $field", async ({ field, file, change }) => {
    const errors = await errorsAfter(() => edit(file, change));
    expect(errors).toEqual([{ file, message: `Missing required field: ${field}` }]);
  });

  it("reports a short definition over 140 characters, and accepts exactly 140", async () => {
    const errors = await errorsAfter(async () => {
      await edit("terms/dropout/en.mdx", (t) => t.replace(/^short: .*$/m, `short: ${"a".repeat(141)}`));
      await edit("terms/dropout/es.mdx", (t) => t.replace(/^short: .*$/m, `short: ${"é".repeat(140)}`));
    });
    expect(errors).toEqual([
      { file: "terms/dropout/en.mdx", message: "Short definition is 141 characters; the limit is 140" },
    ]);
  });

  it("reports a Term in a Section that isn't defined", async () => {
    const errors = await errorsAfter(() =>
      edit("terms/dropout/meta.yaml", (t) => t.replace("regularization", "regularisation")),
    );
    expect(errors).toEqual([
      { file: "terms/dropout/meta.yaml", message: 'Unknown Section "regularisation"' },
    ]);
  });

  it("reports a Term link to a Term that doesn't exist, in either language", async () => {
    const errors = await errorsAfter(async () => {
      await edit("terms/dropout/es.mdx", (t) => t.replace("[[softmax]]", "[[soft-max]]"));
      await edit("terms/softmax/en.mdx", (t) => t.replace("## Intuition\n\n", "## Intuition\n\nSee [[logits]]. "));
    });
    expect(errors).toEqual([
      { file: "terms/dropout/es.mdx", message: 'Link to unknown Term "soft-max"' },
      { file: "terms/softmax/en.mdx", message: 'Link to unknown Term "logits"' },
    ]);
  });

  it("reports a Spanish link whose text lacks the target Term's English name, naming file, link and name", async () => {
    const errors = await errorsAfter(() =>
      edit("terms/softmax/es.mdx", (t) => t.replace("[[attention|attention]]", "[[attention|atención]]")),
    );
    expect(errors).toEqual([
      {
        file: "terms/softmax/es.mdx",
        message:
          'Link [[attention|atención]] must contain the English name of the Term it links to: "Attention"',
      },
    ]);
  });

  it("checks every Spanish prose field for link text, not just the definition", async () => {
    const errors = await errorsAfter(() =>
      edit("terms/dropout/es.mdx", (t) =>
        t.replace("## Intuition\n\n", "## Intuition\n\nComo [[softmax|probabilidades]]. "),
      ),
    );
    expect(errors).toEqual([
      {
        file: "terms/dropout/es.mdx",
        message:
          'Link [[softmax|probabilidades]] must contain the English name of the Term it links to: "Softmax"',
      },
    ]);
  });

  it.each([
    ["a bare link", "[[attention]]"],
    ["the exact name", "[[attention|Attention]]"],
    ["the name in another case", "[[attention|ATTENTION]]"],
    ["an inflected form of the name", "[[attention|attention heads]]"],
    ["a plural", "[[attention|attentions]]"],
  ])("accepts a Spanish link with %s", async (_label, link) => {
    dir = await mkdtemp(join(tmpdir(), "singularity-content-"));
    await cp(VALID, dir, { recursive: true });
    await edit("terms/softmax/es.mdx", (t) => t.replace("[[attention|attention]]", link));
    const result = await loadDictionary(dir);
    expect(result.ok).toBe(true);
  });

  it("applies the link text rule to Spanish only: English links may have any text", async () => {
    dir = await mkdtemp(join(tmpdir(), "singularity-content-"));
    await cp(VALID, dir, { recursive: true });
    await edit("terms/softmax/en.mdx", (t) => t.replace("[[attention|attention layers]]", "[[attention|focus]]"));
    const result = await loadDictionary(dir);
    expect(result.ok).toBe(true);
  });

  it("reports a Term that references a Paper that doesn't exist", async () => {
    const errors = await errorsAfter(() =>
      edit("terms/softmax/meta.yaml", (t) => t.replace("attention-is-all-you-need", "bert")),
    );
    expect(errors).toEqual([{ file: "terms/softmax/meta.yaml", message: 'Unknown Paper "bert"' }]);
  });

  it("reports sources that are not a list of entries", async () => {
    const meta = "terms/dropout/meta.yaml";
    expect(await errorsAfter(() => edit(meta, (t) => `${t}sources: https://example.org\n`))).toEqual([
      { file: meta, message: "sources must be a list of entries with a title and a url" },
    ]);
  });

  it("reports a source with no title, no url or a url that is not http(s)", async () => {
    const meta = "terms/dropout/meta.yaml";
    const errors = await errorsAfter(() =>
      edit(
        meta,
        (t) =>
          `${t}sources:\n  - title: ""\n    url: https://example.org/a\n  - title: No url\n  - title: Local file\n    url: ftp://example.org/b\n  - title: Not a url\n    url: example.org\n  - just a string\n`,
      ),
    );
    expect(errors).toEqual([
      { file: meta, message: "Source 1 needs a non-empty title" },
      { file: meta, message: "Source 2 needs a url" },
      { file: meta, message: 'Source url "ftp://example.org/b" must be an http or https URL' },
      { file: meta, message: 'Source url "example.org" must be an http or https URL' },
      { file: meta, message: "Source 5 must have a title and a url" },
    ]);
  });

  it("reports a source url used twice in one Term", async () => {
    const meta = "terms/dropout/meta.yaml";
    const errors = await errorsAfter(() =>
      edit(meta, (t) => `${t}sources:\n  - title: One\n    url: https://example.org/a\n  - title: Two\n    url: https://example.org/a\n`),
    );
    expect(errors).toEqual([{ file: meta, message: 'Duplicate source url "https://example.org/a"' }]);
  });

  it("reports two Terms with the same name, ignoring case", async () => {
    const errors = await errorsAfter(async (d) => {
      await cp(join(d, "terms/dropout"), join(d, "terms/spatial-dropout"), { recursive: true });
      await edit("terms/spatial-dropout/meta.yaml", (t) => t.replace("Dropout", "dropout"));
    });
    expect(errors).toEqual([
      {
        file: "terms/spatial-dropout/meta.yaml",
        message: 'Duplicate Term name "dropout" (also used by terms/dropout)',
      },
    ]);
  });

  it("reports a Term folder whose name isn't a lowercase kebab-case slug", async () => {
    // A kebab-case rule also makes two folders differing only in case impossible.
    const errors = await errorsAfter(async (d) => {
      await cp(join(d, "terms/dropout"), join(d, "terms/Drop_Path"), { recursive: true });
      await edit("terms/Drop_Path/meta.yaml", (t) => t.replace("Dropout", "Drop path"));
    });
    expect(errors).toEqual([
      {
        file: "terms/Drop_Path",
        message: 'Invalid slug "Drop_Path": use lowercase letters, digits and hyphens',
      },
    ]);
  });

  it("reports a formula that isn't valid LaTeX", async () => {
    const errors = await errorsAfter(() =>
      edit("terms/attention/meta.yaml", (t) => t.replace("\\sqrt{d_k}}", "\\sqrt{d_k}")),
    );
    expect(errors).toHaveLength(1);
    expect(errors[0]).toMatchObject({ file: "terms/attention/meta.yaml" });
    expect(errors[0]!.message).toMatch(/^Formula is not valid LaTeX: /);
  });

  it("reports every problem at once, not just the first", async () => {
    const errors = await errorsAfter(async (d) => {
      await rm(join(d, "terms/dropout/es.mdx"));
      await edit("terms/softmax/meta.yaml", (t) => t.replace("attention-is-all-you-need", "bert"));
      await edit("terms/attention/meta.yaml", (t) => t.replace("attention-transformers", "nope"));
    });
    expect(errors).toEqual([
      { file: "terms/dropout/es.mdx", message: "Missing Spanish (es) version of the Term" },
      { file: "terms/attention/meta.yaml", message: 'Unknown Section "nope"' },
      { file: "terms/softmax/meta.yaml", message: 'Unknown Paper "bert"' },
    ]);
  });

  it("reports a missing sections.yaml instead of crashing", async () => {
    const errors = await errorsAfter((d) => rm(join(d, "sections.yaml")));
    expect(errors).toEqual([{ file: "sections.yaml", message: "Missing sections.yaml" }]);
  });

  it("reports a file that isn't valid YAML instead of crashing", async () => {
    const errors = await errorsAfter(async () => {
      await edit("terms/dropout/meta.yaml", (t) => t.replace("name: Dropout", "name: [Dropout"));
      await edit("terms/softmax/es.mdx", (t) => t.replace(/^short: (.*)$/m, 'short: "$1'));
    });
    expect(errors.map((e) => e.file)).toEqual(["terms/dropout/meta.yaml", "terms/softmax/es.mdx"]);
    for (const e of errors) expect(e.message).toMatch(/^Invalid YAML: /);
  });

  it("reads files with Windows line endings", async () => {
    const result = await errorsAfter(async () => {
      await edit("terms/dropout/en.mdx", (t) => t.replaceAll("\n", "\r\n"));
      await edit("terms/dropout/meta.yaml", (t) => t.replace("regularization", "nope"));
    });
    // Only the planted error: the CRLF file still parses.
    expect(result).toEqual([{ file: "terms/dropout/meta.yaml", message: 'Unknown Section "nope"' }]);
  });

  it("reports malformed and repeated Sections", async () => {
    const errors = await errorsAfter(() =>
      edit("sections.yaml", (t) => t + "- slug: fundamentals\n  name: Other\n- slug: evaluation\n"),
    );
    expect(errors).toEqual([
      { file: "sections.yaml", message: 'Duplicate Section "fundamentals"' },
      { file: "sections.yaml", message: 'Section "evaluation" is missing its name' },
    ]);
  });

  it("reports Paper fields of the wrong type", async () => {
    const errors = await errorsAfter(() =>
      edit("papers/attention-is-all-you-need.yaml", (t) =>
        t.replace(/^year: .*$/m, "year: soon").replace(/^authors:[\s\S]*?(?=^\w)/m, "authors: Vaswani\n"),
      ),
    );
    expect(errors).toEqual([
      { file: "papers/attention-is-all-you-need.yaml", message: "authors must be a list of names" },
      { file: "papers/attention-is-all-you-need.yaml", message: "year must be a whole number" },
    ]);
  });

  it("reports a Paper missing a required field", async () => {
    const errors = await errorsAfter(() =>
      edit("papers/attention-is-all-you-need.yaml", (t) => t.replace(/^url: .*\n/m, "")),
    );
    expect(errors).toEqual([
      { file: "papers/attention-is-all-you-need.yaml", message: "Missing required field: url" },
    ]);
  });
});

describe("a content directory with no Papers yet", () => {
  it("loads without a papers folder", async () => {
    const dir = await mkdtemp(join(tmpdir(), "singularity-content-"));
    try {
      await cp(VALID, dir, { recursive: true });
      await rm(join(dir, "papers"), { recursive: true });
      for (const slug of ["softmax", "attention"]) {
        const file = join(dir, `terms/${slug}/meta.yaml`);
        const text = await readFile(file, "utf8");
        await writeFile(file, text.replace(/^papers:.*\n(  - .*\n)*/m, ""));
      }
      const result = await loadDictionary(dir);
      expect(result.ok && result.dictionary.papers).toEqual([]);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
