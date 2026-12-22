import { describe, expect, it } from "vitest";
import { adaptiveSettings, sharpPixelRatio } from "../src/graph/adaptive.ts";

const capable = { reducedMotion: false, deviceMemory: 8 };

describe("adaptive settings", () => {
  it("turns when idle on a capable device, or one that reports nothing", () => {
    expect(adaptiveSettings(capable)).toEqual({ autoRotate: true });
    expect(adaptiveSettings({ ...capable, deviceMemory: 5 })).toEqual({ autoRotate: true });
    expect(adaptiveSettings({ reducedMotion: false })).toEqual({ autoRotate: true });
  });

  it.each([
    ["at most 4 GiB of memory", { deviceMemory: 4 }],
    ["Save-Data", { saveData: true }],
    ["reduced motion", { reducedMotion: true }],
  ])("stops the idle turn under %s", (_, signals) => {
    expect(adaptiveSettings({ ...capable, ...signals })).toEqual({ autoRotate: false });
  });
});

describe("pixel ratio", () => {
  it("is the screen's own, up to 2", () => {
    expect([1, 1.5, 2, 3].map(sharpPixelRatio)).toEqual([1, 1.5, 2, 2]);
  });
});
