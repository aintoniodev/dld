import { describe, expect, it } from "vitest";
import { LOADING_STAGES, loadingProgress, titleWords } from "../src/graph/loading.ts";

describe("loading screen", () => {
  it("reveals the title one word at a time", () => {
    expect(titleWords("Diccionario de Deep Learning")).toEqual(["Diccionario", "de", "Deep", "Learning"]);
    expect(titleWords("  Deep   Learning Dictionary ")).toEqual(["Deep", "Learning", "Dictionary"]);
    expect(titleWords("")).toEqual([]);
  });

  it("fills the progress bar from empty to full as each stage finishes", () => {
    const values = LOADING_STAGES.map((stage) => loadingProgress(stage));
    expect(values[0]).toBe(0);
    expect(values.at(-1)).toBe(1);
    expect(values).toEqual([...values].sort((a, b) => a - b));
    expect(new Set(values).size).toBe(values.length);
  });
});
