import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { loadDictionary } from "../src/content/index.ts";

const VALID = join(import.meta.dirname, "fixtures/valid");

describe("replaces, Check and Spells of a valid content directory", () => {
  it("exposes replaces and Check per language on the Term", async () => {
    const result = await loadDictionary(VALID);
    if (!result.ok) throw new Error(JSON.stringify(result.errors));
    const softmax = result.dictionary.terms.find((t) => t.slug === "softmax")!;
    expect(softmax.content.en.replaces).toEqual(["make the scores add up", "pick the most likely one"]);
    expect(softmax.content.es.replaces).toEqual(["que las puntuaciones sumen uno"]);
    expect(softmax.content.en.check).toBe("The outputs are all positive and sum to 1.");
    expect(softmax.content.es.check).toBe("Las salidas son positivas y suman 1.");
    // A Term with neither has an empty list and no Check.
    const dropout = result.dictionary.terms.find((t) => t.slug === "dropout")!;
    expect(dropout.content.en.replaces).toEqual([]);
    expect(dropout.content.en.check).toBeUndefined();
  });

  it("keeps Check out of the other parts, wherever it sits between the headings", async () => {
    const result = await loadDictionary(VALID);
    if (!result.ok) throw new Error(JSON.stringify(result.errors));
    const attention = result.dictionary.terms.find((t) => t.slug === "attention")!;
    expect(attention.content.en.heardInTheWild).toBe("— A: Is attention the bottleneck here?\n— B: Sure.");
    expect(attention.content.en.check).toBe("Shuffle the inputs; the output must change.");
  });

  it("loads Spells and tells each Term which Spells list it", async () => {
    const result = await loadDictionary(VALID);
    if (!result.ok) throw new Error(JSON.stringify(result.errors));
    expect(result.dictionary.spells).toEqual([
      {
        slug: "weigh-the-inputs",
        name: "Weigh the inputs",
        problem: {
          en: "A model has to focus on the inputs that matter and ignore the rest.",
          es: "Un modelo tiene que centrarse en las entradas que importan e ignorar el resto.",
        },
        vague: ["que mire lo importante", "más foco"],
        terms: ["attention", "softmax"],
        alsoConsidered: [],
        cast: "2026-12-17",
      },
    ]);
    const spellsOf = Object.fromEntries(result.dictionary.terms.map((t) => [t.slug, t.spells]));
    expect(spellsOf).toEqual({ softmax: ["weigh-the-inputs"], dropout: [], attention: ["weigh-the-inputs"] });
  });

  it("does not turn a Spell into a Connection", async () => {
    const result = await loadDictionary(VALID);
    if (!result.ok) throw new Error(JSON.stringify(result.errors));
    // dropout is not in the Spell and has no link; attention and softmax already link to each other.
    expect(result.dictionary.connections).toEqual([{ source: "attention", target: "softmax" }]);
  });
});

describe("invalid replaces, Check and Spells", () => {
  let dir: string;
  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  async function errorsAfter(mutate: () => Promise<void>) {
    dir = await mkdtemp(join(tmpdir(), "dld-spells-"));
    await cp(VALID, dir, { recursive: true });
    await mutate();
    const result = await loadDictionary(dir);
    if (result.ok) throw new Error("expected validation errors, got a Dictionary");
    return result.errors;
  }
  async function edit(file: string, change: (text: string) => string) {
    const path = join(dir, file);
    await writeFile(path, change(await readFile(path, "utf8")));
  }
  const editSpell = (change: (text: string) => string) => edit("spells/weigh-the-inputs.yaml", change);
  const SPELL = "spells/weigh-the-inputs.yaml";

  it("reports a replaces list with more than 5 items or an item over 40 characters", async () => {
    const errors = await errorsAfter(async () => {
      await edit("terms/softmax/en.mdx", (t) =>
        t.replace(/replaces:\n(  - .*\n)+/, `replaces: [a, b, c, d, e, f]\n`),
      );
      await edit("terms/softmax/es.mdx", (t) => t.replace(/  - .*\n/, `  - ${"x".repeat(41)}\n`));
    });
    expect(errors).toEqual([
      { file: "terms/softmax/es.mdx", message: `replaces item "${"x".repeat(41)}" is 41 characters; the limit is 40` },
      { file: "terms/softmax/en.mdx", message: "replaces has 6 items; the limit is 5" },
    ]);
  });

  it("accepts 5 items and an item of exactly 40 characters", async () => {
    dir = await mkdtemp(join(tmpdir(), "dld-spells-"));
    await cp(VALID, dir, { recursive: true });
    await edit("terms/softmax/en.mdx", (t) => t.replace(/replaces:\n(  - .*\n)+/, `replaces: [a, b, c, d, "${"x".repeat(40)}"]\n`));
    expect((await loadDictionary(dir)).ok).toBe(true);
  });

  it.each([
    ["a string", "replaces: nope\n"],
    ["a list with an empty string", 'replaces: ["", b]\n'],
    ["a list with a number", "replaces: [1, b]\n"],
  ])("reports replaces that is %s", async (_label, line) => {
    const errors = await errorsAfter(() =>
      edit("terms/softmax/en.mdx", (t) => t.replace(/replaces:\n(  - .*\n)+/, line)),
    );
    expect(errors).toEqual([{ file: "terms/softmax/en.mdx", message: "replaces must be a list of non-empty strings" }]);
  });

  it("reports a Check with a Term link or over 60 English words", async () => {
    const errors = await errorsAfter(async () => {
      await edit("terms/softmax/en.mdx", (t) => t.replace("sum to 1.", "sum to 1, as [[attention]] wants."));
      await edit("terms/attention/en.mdx", (t) => t.replace("Shuffle the inputs; the output must change.", Array(61).fill("word").join(" ")));
    });
    expect(errors).toEqual([
      { file: "terms/attention/en.mdx", message: "Check is 61 words; the limit is 60" },
      { file: "terms/softmax/en.mdx", message: "Check must not contain Term links" },
    ]);
  });

  it("requires a Check, in both languages, on every Term a Spell lists", async () => {
    const errors = await errorsAfter(async () => {
      await edit("terms/softmax/en.mdx", (t) => t.replace(/\n## Check\n\n.*\n/, ""));
      await edit("terms/attention/es.mdx", (t) => t.replace(/\n## Check\n\n.*\n/, ""));
    });
    expect(errors).toEqual([
      { file: "terms/attention/es.mdx", message: 'Missing Check: required because the Term is listed in the Spell "weigh-the-inputs"' },
      { file: "terms/softmax/en.mdx", message: 'Missing Check: required because the Term is listed in the Spell "weigh-the-inputs"' },
    ]);
  });

  it("requires a Check on a Term that is only alsoConsidered", async () => {
    const errors = await errorsAfter(() => editSpell((t) => t.replace("cast:", "alsoConsidered: [dropout]\ncast:")));
    expect(errors.map((e) => e.file)).toEqual(["terms/dropout/es.mdx", "terms/dropout/en.mdx"]);
  });

  it.each([
    ["name", (t: string) => t.replace(/^name: .*\n/m, ""), "Missing required field: name"],
    ["problem", (t: string) => t.replace(/^problem:\n  en: .*\n  es: .*\n/m, ""), "Missing required field: problem (one sentence per language: en, es)"],
    ["a Spanish problem", (t: string) => t.replace(/^  es: .*\n/m, ""), "Missing required field: problem.es"],
    ["vague", (t: string) => t.replace(/^vague:\n(  - .*\n)+/m, ""), "Missing required field: vague"],
    ["an empty vague list", (t: string) => t.replace(/^vague:\n(  - .*\n)+/m, "vague: []\n"), "vague must be a non-empty list of the user's own words"],
    ["terms", (t: string) => t.replace(/^terms: .*\n/m, ""), "Missing required field: terms"],
    ["a single Term", (t: string) => t.replace("[attention, softmax]", "[attention]"), "A Spell casts at least 2 Terms together"],
    ["cast", (t: string) => t.replace(/^cast: .*\n/m, ""), "Missing required field: cast"],
    ["a date that is not a date", (t: string) => t.replace("2026-12-17", "2026-13-40"), 'cast must be a date as YYYY-MM-DD, not "2026-13-40"'],
    ["a date in words", (t: string) => t.replace("2026-12-17", "yesterday"), 'cast must be a date as YYYY-MM-DD, not "yesterday"'],
    ["a Term that does not exist", (t: string) => t.replace("[attention, softmax]", "[attention, soft-max]"), 'Unknown Term "soft-max" in terms'],
    ["a Term listed twice", (t: string) => t.replace("[attention, softmax]", "[attention, softmax, attention]"), 'terms lists "attention" twice'],
    ["an unknown alsoConsidered", (t: string) => t.replace("cast:", "alsoConsidered: [nope]\ncast:"), 'Unknown Term "nope" in alsoConsidered'],
    ["a Term in both lists", (t: string) => t.replace("cast:", "alsoConsidered: [softmax]\ncast:"), 'Term "softmax" is in both terms and alsoConsidered'],
  ])("reports a Spell with %s", async (_label, change, message) => {
    const errors = await errorsAfter(() => editSpell(change));
    expect(errors).toEqual([{ file: SPELL, message }]);
  });

  it("reports a Spell file whose name is not a slug, and two Spells with the same name", async () => {
    const errors = await errorsAfter(async () => {
      await cp(join(dir, SPELL), join(dir, "spells/Weigh_Inputs.yaml"));
      await cp(join(dir, SPELL), join(dir, "spells/weigh-inputs.yaml"));
    });
    expect(errors).toEqual([
      { file: "spells/Weigh_Inputs.yaml", message: 'Invalid slug "Weigh_Inputs": use lowercase letters, digits and hyphens' },
      { file: "spells/weigh-inputs.yaml", message: 'Duplicate Spell name "Weigh the inputs" (also used by spells/Weigh_Inputs.yaml)' },
      { file: SPELL, message: 'Duplicate Spell name "Weigh the inputs" (also used by spells/Weigh_Inputs.yaml)' },
    ]);
  });

  it("reports a Spell file that is not YAML, instead of crashing", async () => {
    const errors = await errorsAfter(() => editSpell(() => "name: [Weigh\n"));
    expect(errors).toHaveLength(1);
    expect(errors[0]!.message).toMatch(/^Invalid YAML: /);
  });
});

describe("a content directory with no Spells yet", () => {
  it("loads without a spells folder, and a Term needs no Check", async () => {
    const dir = await mkdtemp(join(tmpdir(), "dld-spells-"));
    try {
      await cp(VALID, dir, { recursive: true });
      await rm(join(dir, "spells"), { recursive: true });
      await writeFile(join(dir, "terms/softmax/en.mdx"), (await readFile(join(dir, "terms/softmax/en.mdx"), "utf8")).replace(/\n## Check\n\n.*\n/, ""));
      const result = await loadDictionary(dir);
      expect(result.ok && result.dictionary.spells).toEqual([]);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
