import { describe, expect, it } from "vitest";
import { THEMES, createPreferences } from "../src/graph/preferences.ts";
import type { StorageLike } from "../src/site/storage.ts";
import { legendItems, sectionColours } from "../src/graph/sections.ts";
import { copyText, shareLink, termPageUrl } from "../src/graph/share.ts";
import { labelTermLinks, resolveTermLinks, termToMarkdown, type MarkdownTerm } from "../src/graph/markdown.ts";
import { createSoundPlayer, SOUND_NAMES, type AudioContextLike } from "../src/graph/sounds.ts";

const sections = ["fundamentals", "regularization", "architectures"];

describe("Section colours", () => {
  it("gives every Section its own colour, stable by its position in dictionary order", () => {
    const colours = sectionColours(sections);
    expect(new Set(Object.values(colours)).size).toBe(sections.length);
    expect(sectionColours(sections)).toEqual(colours);
    expect(sectionColours([...sections, "evaluation"])["architectures"]).toBe(colours["architectures"]);
  });

  it("covers a Section it has not seen before, reusing the palette rather than failing", () => {
    const many = Array.from({ length: 20 }, (_, i) => `s${i}`);
    const colours = sectionColours(many);
    expect(Object.keys(colours)).toHaveLength(20);
    expect(Object.values(colours).every((colour) => colour.length > 0)).toBe(true);
  });

  it("lists in the legend only the Sections that have Terms, in order, with their title and colour", () => {
    // "regularization" has a name but no Terms, so it stays out of the legend.
    const items = legendItems(
      sections,
      { architectures: "Architectures", fundamentals: "Fundamentals", regularization: "Regularization" },
      new Set(["fundamentals", "architectures"]),
    );
    expect(items.map((i) => i.slug)).toEqual(["fundamentals", "architectures"]);
    expect(items.map((i) => i.name)).toEqual(["Fundamentals", "Architectures"]);
    expect(items[1]!.colour).toBe(sectionColours(sections)["architectures"]);
  });
});

/** A storage backed by a map, or one that throws on every call (blocked storage). */
function memoryStorage(): StorageLike & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return { data, getItem: (key) => data.get(key) ?? null, setItem: (key, value) => void data.set(key, value) };
}
const blockedStorage: StorageLike = {
  getItem() {
    throw new DOMException("blocked", "SecurityError");
  },
  setItem() {
    throw new DOMException("blocked", "SecurityError");
  },
};

describe("preferences", () => {
  it("defaults to sounds on and plain colours", () => {
    expect(createPreferences(memoryStorage()).get()).toEqual({ muted: false, colourBySection: false, theme: "color", arrowHintSeen: false });
  });

  it("remembers mute and colour in storage and reads them back in a new session", () => {
    const storage = memoryStorage();
    const first = createPreferences(storage);
    first.setMuted(true);
    first.setColourBySection(true);
    first.setTheme("dark");
    first.markArrowHintSeen();

    expect(createPreferences(storage).get()).toEqual({ muted: true, colourBySection: true, theme: "dark", arrowHintSeen: true });
  });

  it("notifies subscribers on change, with a stable snapshot in between", () => {
    const prefs = createPreferences(memoryStorage());
    let calls = 0;
    const stop = prefs.subscribe(() => calls++);
    const before = prefs.get();
    expect(prefs.get()).toBe(before);
    prefs.setMuted(true);
    expect(calls).toBe(1);
    expect(prefs.get()).not.toBe(before);
    stop();
    prefs.setMuted(false);
    expect(calls).toBe(1);
  });

  it("keeps working in memory when storage is blocked or missing", () => {
    for (const storage of [blockedStorage, null]) {
      const prefs = createPreferences(storage);
      expect(prefs.get().muted).toBe(false);
      expect(() => prefs.setMuted(true)).not.toThrow();
      expect(prefs.get().muted).toBe(true);
    }
  });

  it("ignores stored values it does not recognise", () => {
    const storage = memoryStorage();
    storage.setItem("dld-muted", "banana");
    storage.setItem("dld-theme", "sepia");
    expect(createPreferences(storage).get().muted).toBe(false);
    expect(createPreferences(storage).get().theme).toBe("color");
  });

  it("starts in Colour, keeps a stored light or dark, and maps the retired system choice to Colour", () => {
    const storage = memoryStorage();
    const prefs = createPreferences(storage);
    expect(prefs.get().theme).toBe("color");
    expect(THEMES).toEqual(["color", "light", "dark"]);

    storage.setItem("dld-theme", "system");
    expect(createPreferences(storage).get().theme).toBe("color");

    prefs.setTheme("light");
    expect(prefs.get().theme).toBe("light");
    expect(storage.data.get("dld-theme")).toBe("light");
    expect(createPreferences(storage).get().theme).toBe("light");

    prefs.setTheme("dark");
    expect(createPreferences(storage).get().theme).toBe("dark");

    prefs.setTheme("color");
    expect(createPreferences(storage).get().theme).toBe("color");
  });

  it("remembers that the ← → hint was shown, so a later visit does not show it again", () => {
    const storage = memoryStorage();
    const first = createPreferences(storage);
    expect(first.get().arrowHintSeen).toBe(false);
    first.markArrowHintSeen();
    expect(first.get().arrowHintSeen).toBe(true);
    expect(createPreferences(storage).get().arrowHintSeen).toBe(true);
    expect(createPreferences(blockedStorage).get().arrowHintSeen).toBe(false);
  });

  it("keeps the theme in memory when storage is blocked", () => {
    const prefs = createPreferences(blockedStorage);
    expect(() => prefs.setTheme("dark")).not.toThrow();
    expect(prefs.get().theme).toBe("dark");
  });
});

function fakeAudio() {
  const oscillators: { frequency: number; started: boolean }[] = [];
  let resumed = 0;
  const context: AudioContextLike = {
    currentTime: 0,
    state: "suspended",
    destination: {},
    resume: async () => void resumed++,
    createGain: () => ({ gain: { setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} }),
    createOscillator() {
      const osc = { type: "sine" as OscillatorType, frequency: { value: 0 }, started: false, connect() {}, start() { osc.started = true; }, stop() {} };
      oscillators.push({ get frequency() { return osc.frequency.value; }, get started() { return osc.started; } });
      return osc;
    },
  };
  return { context, oscillators, resumed: () => resumed };
}

describe("sounds", () => {
  it("plays every named sound as one or more tones", () => {
    const audio = fakeAudio();
    const player = createSoundPlayer({ isMuted: () => false, createContext: () => audio.context });
    player.unlock();
    for (const name of SOUND_NAMES) {
      const before = audio.oscillators.length;
      player.play(name);
      expect(audio.oscillators.length, name).toBeGreaterThan(before);
    }
    expect(audio.oscillators.every((o) => o.started && o.frequency > 0)).toBe(true);
    expect(audio.resumed()).toBeGreaterThan(0);
  });

  it("covers typing, selecting a Term and moving between Terms", () => {
    expect(SOUND_NAMES).toEqual(expect.arrayContaining(["type", "select", "move"]));
  });

  it("makes no sound, and no audio context, before the first user gesture", () => {
    let created = 0;
    const audio = fakeAudio();
    const player = createSoundPlayer({ isMuted: () => false, createContext: () => (created++, audio.context) });
    player.play("select");
    expect(audio.oscillators).toHaveLength(0);
    expect(created).toBe(0);
    player.unlock();
    player.play("select");
    expect(audio.oscillators.length).toBeGreaterThan(0);
  });

  it("is silent while muted, and does not even create an audio context", () => {
    let created = 0;
    const audio = fakeAudio();
    const player = createSoundPlayer({ isMuted: () => true, createContext: () => (created++, audio.context) });
    player.unlock();
    player.play("select");
    expect(audio.oscillators).toHaveLength(0);
    expect(created).toBe(0);
  });

  it("plays again once unmuted", () => {
    let muted = true;
    const audio = fakeAudio();
    const player = createSoundPlayer({ isMuted: () => muted, createContext: () => audio.context });
    player.unlock();
    player.play("select");
    muted = false;
    player.play("select");
    expect(audio.oscillators.length).toBeGreaterThan(0);
  });

  it("never throws when audio is unavailable", () => {
    const quiet = createSoundPlayer({ isMuted: () => false, createContext: () => null });
    quiet.unlock();
    expect(() => quiet.play("select")).not.toThrow();
    const broken = createSoundPlayer({
      isMuted: () => false,
      createContext: () => {
        throw new Error("no audio");
      },
    });
    expect(() => broken.unlock()).not.toThrow();
    expect(() => broken.play("select")).not.toThrow();
  });
});

describe("share", () => {
  it("builds the Term page's address from the page's own origin, dropping other state", () => {
    expect(termPageUrl("https://aintonio.dev/deeplearningdictionary/en/?q=soft&term=dropout#x", "/deeplearningdictionary/en/terms/attention/")).toBe(
      "https://aintonio.dev/deeplearningdictionary/en/terms/attention/",
    );
    expect(termPageUrl("http://127.0.0.1:4395/deeplearningdictionary/", "/deeplearningdictionary/terms/softmax/")).toBe(
      "http://127.0.0.1:4395/deeplearningdictionary/terms/softmax/",
    );
  });

  it("uses the native share sheet when there is one", async () => {
    const calls: unknown[] = [];
    const result = await shareLink({ url: "https://x/?term=a", title: "Attention" }, { share: async (data) => void calls.push(data) });
    expect(result).toBe("shared");
    expect(calls).toEqual([{ url: "https://x/?term=a", title: "Attention" }]);
  });

  it("stays quiet when the reader dismisses the share sheet", async () => {
    const result = await shareLink(
      { url: "https://x/?term=a", title: "Attention" },
      {
        share: async () => {
          throw new DOMException("cancelled", "AbortError");
        },
        writeText: async () => {
          throw new Error("must not copy after a dismissal");
        },
      },
    );
    expect(result).toBe("dismissed");
  });

  it("copies the link when there is no share sheet, or sharing fails", async () => {
    const copied: string[] = [];
    const writeText = async (text: string) => void copied.push(text);
    expect(await shareLink({ url: "https://x/?term=a", title: "A" }, { writeText })).toBe("copied");
    expect(
      await shareLink(
        { url: "https://x/?term=b", title: "B" },
        {
          share: async () => {
            throw new TypeError("not allowed");
          },
          writeText,
        },
      ),
    ).toBe("copied");
    expect(copied).toEqual(["https://x/?term=a", "https://x/?term=b"]);
  });

  it("reports failure when nothing can share or copy", async () => {
    expect(await shareLink({ url: "u", title: "t" }, {})).toBe("failed");
    expect(
      await copyText("x", {
        writeText: async () => {
          throw new Error("denied");
        },
      }),
    ).toBe(false);
  });

  it("falls back to the legacy copy command when the clipboard API is missing", async () => {
    const texts: string[] = [];
    expect(await copyText("hola", { legacyCopy: (text) => (texts.push(text), true) })).toBe(true);
    expect(texts).toEqual(["hola"]);
  });
});

const attention: MarkdownTerm = {
  slug: "attention",
  name: "Attention",
  sectionName: "Attention & Transformers",
  short: "Lets each position draw information from others.",
  definition: "Weights come from a [[softmax|softmax]].\n\nIt is the core of the [[transformer|Transformer]].",
  intuition: "Looking for answers in a library.",
  formula: "\\mathrm{softmax}(QK^\\top) V",
  heardInTheWild: "— A: Is it broken?\n— B: Probably not.",
  check: "Shuffle the keys; the output must change.",
  avoid: "Reading weights as explanations.",
  connectsTo: [
    { slug: "softmax", name: "Softmax" },
    { slug: "transformer", name: "Transformer" },
  ],
  papers: [{ title: "Attention Is All You Need", year: 2017, url: "https://arxiv.org/abs/1706.03762" }],
  sources: [{ title: "The Illustrated Transformer", url: "https://jalammar.github.io/illustrated-transformer/" }],
};
const labels = { intuition: "Intuition", formula: "Formula", heardInTheWild: "Heard in the wild", check: "Check", avoid: "Avoid", connectsTo: "Connects to", papers: "Papers", sources: "Sources", siteTitle: "Words for the Singularity" };

describe("Term as Markdown", () => {
  const markdown = termToMarkdown(attention, labels);

  it("starts with the Term's name, its Section and the short definition", () => {
    expect(markdown.startsWith("# Attention\n")).toBe(true);
    expect(markdown).toContain("*Attention & Transformers*");
    expect(markdown).toContain("**Lets each position draw information from others.**");
  });

  it("carries every field, under the active language's headings, in the panel's order", () => {
    const order = ["Weights come from", "## Intuition", "Looking for answers", "## Formula", "$$", "## Heard in the wild", "— A: Is it broken?", "## Check", "Shuffle the keys", "## Avoid", "Reading weights", "## Connects to", "## Papers", "## Sources"];
    const positions = order.map((part) => markdown.indexOf(part));
    expect(positions.every((p) => p >= 0)).toBe(true);
    expect([...positions].sort((a, b) => a - b)).toEqual(positions);
    expect(markdown).toContain("$$\n\\mathrm{softmax}(QK^\\top) V\n$$");
  });

  it("keeps each line of the dialogue as its own paragraph", () => {
    expect(markdown).toContain("— A: Is it broken?\n\n— B: Probably not.");
  });

  it("links the Term to its own page in the dictionary", () => {
    expect(markdown).toContain("[[attention|Words for the Singularity]]");
  });

  it("lists connections as Term links and papers as links to their source", () => {
    expect(markdown).toContain("- [[softmax|Softmax]]");
    expect(markdown).toContain("- [Attention Is All You Need](https://arxiv.org/abs/1706.03762) (2017)");
    expect(markdown).toContain("## Sources\n\n- [The Illustrated Transformer](https://jalammar.github.io/illustrated-transformer/)");
  });

  it("omits the blocks a Term does not have", () => {
    const bare = termToMarkdown({ ...attention, formula: undefined, avoid: undefined, check: undefined, connectsTo: [], papers: [], sources: [] }, labels);
    for (const heading of ["## Formula", "## Check", "## Avoid", "## Connects to", "## Papers", "## Sources"]) expect(bare).not.toContain(heading);
    expect(bare).toContain("## Intuition");
  });

  it("turns Term links into real links once the site address is known", () => {
    const resolved = resolveTermLinks(markdown, (slug) => `https://x/es/?term=${slug}`);
    expect(resolved).toContain("[softmax](https://x/es/?term=softmax)");
    expect(resolved).toContain("- [Softmax](https://x/es/?term=softmax)");
    expect(resolved).not.toContain("[[");
  });

  it("spells out a bare [[slug]] with the Term's name and leaves labelled links alone", () => {
    expect(labelTermLinks("a [[softmax]] b [[transformer|the Transformer]]", (slug) => slug.toUpperCase())).toBe(
      "a [[softmax|SOFTMAX]] b [[transformer|the Transformer]]",
    );
  });

  it("resolves a bare [[slug]] to the slug itself", () => {
    expect(resolveTermLinks("see [[softmax]]", (slug) => `/${slug}`)).toBe("see [softmax](/softmax)");
  });
});

describe("the 12 Sections of the real dictionary", () => {
  it("each get their own colour", async () => {
    const { readFile } = await import("node:fs/promises");
    const { parse } = await import("yaml");
    const sections = (parse(await readFile("content/sections.yaml", "utf8")) as { slug: string }[]).map((s) => s.slug);
    expect(sections).toHaveLength(12);
    expect(new Set(Object.values(sectionColours(sections))).size).toBe(12);
  });
});
