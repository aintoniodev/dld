import { describe, expect, it } from "vitest";
import { adaptiveSettings } from "../src/graph/adaptive.ts";

const full = { reducedMotion: false, devicePixelRatio: 3 };

describe("adaptive settings", () => {
  it("gives a capable device the full rendering: capped pixel ratio, MSAA, auto-rotate", () => {
    expect(adaptiveSettings({ ...full, deviceMemory: 8 })).toEqual({ lowPower: false, pixelRatio: 2, antialias: true, autoRotate: true });
    expect(adaptiveSettings(full)).toEqual({ lowPower: false, pixelRatio: 2, antialias: true, autoRotate: true });
    expect(adaptiveSettings({ ...full, devicePixelRatio: 1 })).toMatchObject({ pixelRatio: 1, lowPower: false });
  });

  it("cuts rendering down when the device reports at most 4 GiB of memory", () => {
    expect(adaptiveSettings({ ...full, deviceMemory: 4 })).toEqual({ lowPower: true, pixelRatio: 1, antialias: false, autoRotate: false });
    expect(adaptiveSettings({ ...full, deviceMemory: 2 })).toMatchObject({ lowPower: true, pixelRatio: 1, antialias: false });
    expect(adaptiveSettings({ ...full, deviceMemory: 5 })).toMatchObject({ lowPower: false });
  });

  it("cuts rendering down under Save-Data", () => {
    expect(adaptiveSettings({ ...full, saveData: true, deviceMemory: 8 })).toMatchObject({ lowPower: true, pixelRatio: 1, antialias: false, autoRotate: false });
  });

  it("keeps the picture sharp under prefers-reduced-motion, without the idle turn", () => {
    expect(adaptiveSettings({ reducedMotion: true, devicePixelRatio: 3, deviceMemory: 8 })).toMatchObject({
      lowPower: false,
      pixelRatio: 2,
      antialias: true,
      autoRotate: false,
    });
  });
});
