import { describe, expect, it } from "vitest";
import { mostConnected, placeLabels, type LabelItem } from "../src/graph/labels.ts";

const viewport = { width: 400, height: 300 };
const item = (slug: string, x: number, y: number, extra: Partial<LabelItem> = {}): LabelItem => ({ slug, x, y, radius: 10, width: 60, height: 12, insist: false, ...extra });
const place = (items: LabelItem[]) => placeLabels(items, items, viewport);

describe("placing the names of the graph's Terms", () => {
  it("puts a name below its node when there is room", () => {
    expect(place([item("a", 200, 150)]).get("a")).toMatchObject({ side: "below", left: 170, top: 165 });
  });

  it("moves a name to another side rather than over someone else's node", () => {
    const placed = place([item("a", 200, 150), item("b", 200, 175)]);
    expect(placed.get("a")!.side).toBe("above");
    expect(placed.get("b")!.side).toBe("below");
  });

  it("leaves out a name with no clean spot, unless it insists", () => {
    const crowd = [[200, 172], [200, 128], [240, 150], [160, 150]].map(([x, y], i) => item(`n${i}`, x!, y!, { radius: 14 }));
    const named = (insist: boolean) => placeLabels([item("a", 200, 150, { insist })], crowd, viewport).has("a");
    expect(named(false)).toBe(false);
    expect(named(true)).toBe(true);
  });

  it("keeps the side a name already had while it still fits", () => {
    expect(place([item("a", 200, 150, { side: "right" })]).get("a")!.side).toBe("right");
  });

  it("keeps names inside the view", () => {
    expect(place([item("a", 200, 290)]).get("a")!.side).toBe("above");
    expect(place([item("a", 12, 150)]).get("a")!.side).toBe("right");
  });
});

it("finds the most connected Terms, ties by slug", () => {
  expect([...mostConnected([{ slug: "c", degree: 2 }, { slug: "b", degree: 5 }, { slug: "a", degree: 2 }], 2)]).toEqual(["b", "a"]);
});
