import { describe, expect, it } from "vitest";
import { adjacentSlug, carouselIndexAt, connectionId, emphasis, formatPosition, isNearSlide, positionOf } from "../src/graph/model.ts";
import { readTermParam, withTermParam } from "../src/site/url-state.ts";

const order = ["softmax", "dropout", "attention"];

describe("browsing order", () => {
  it("moves to the next and previous Term in dictionary order", () => {
    expect(adjacentSlug(order, "dropout", 1)).toBe("attention");
    expect(adjacentSlug(order, "dropout", -1)).toBe("softmax");
  });

  it("stops at both ends instead of wrapping", () => {
    expect(adjacentSlug(order, "softmax", -1)).toBeUndefined();
    expect(adjacentSlug(order, "attention", 1)).toBeUndefined();
  });

  it("has no neighbour for an unknown Term", () => {
    expect(adjacentSlug(order, "nope", 1)).toBeUndefined();
  });

  it("numbers positions from 1 out of the total", () => {
    expect(positionOf(order, "softmax")).toEqual({ position: 1, total: 3 });
    expect(positionOf(order, "attention")).toEqual({ position: 3, total: 3 });
  });

  it("writes the position as a zero-padded counter", () => {
    expect(formatPosition({ position: 7, total: 35 })).toBe("07 / 35");
    expect(formatPosition({ position: 35, total: 35 })).toBe("35 / 35");
    expect(formatPosition({ position: 3, total: 120 })).toBe("003 / 120");
  });
});

describe("term URL state", () => {
  const known = new Set(order);

  it("reads the open Term from the query string", () => {
    expect(readTermParam("?term=dropout", known)).toBe("dropout");
  });

  it("ignores a missing or unknown Term", () => {
    expect(readTermParam("", known)).toBeNull();
    expect(readTermParam("?term=nope", known)).toBeNull();
    expect(readTermParam("?q=softmax", known)).toBeNull();
  });

  it("sets and clears the Term while keeping other parameters", () => {
    expect(withTermParam("", "softmax")).toBe("?term=softmax");
    expect(withTermParam("?q=norm&term=dropout", "softmax")).toBe("?q=norm&term=softmax");
    expect(withTermParam("?q=norm&term=dropout", null)).toBe("?q=norm");
    expect(withTermParam("?term=dropout", null)).toBe("");
  });
});

describe("emphasis", () => {
  const connections = [
    { source: "attention", target: "softmax" },
    { source: "attention", target: "transformer" },
    { source: "dropout", target: "overfitting" },
  ];

  it("lights up the connections that touch a focused Term and marks the Terms at their far ends as near", () => {
    const result = emphasis(new Set(["attention"]), connections);

    expect(result.connections).toEqual(new Set([connectionId("attention", "softmax"), connectionId("attention", "transformer")]));
    expect(result.near).toEqual(new Set(["softmax", "transformer"]));
  });

  it("does not mark a focused Term as near, even when two focused Terms are connected", () => {
    const result = emphasis(new Set(["attention", "softmax"]), connections);

    expect(result.near).toEqual(new Set(["transformer"]));
  });

  it("lights up nothing when no Term is focused", () => {
    expect(emphasis(new Set(), connections)).toEqual({ near: new Set(), connections: new Set() });
  });
});

describe("carousel position", () => {
  it("picks the slide nearest to the scroll position", () => {
    expect(carouselIndexAt(0, 375, 35)).toBe(0);
    expect(carouselIndexAt(375 * 3 + 100, 375, 35)).toBe(3);
    expect(carouselIndexAt(375 * 3 + 200, 375, 35)).toBe(4);
  });

  it("stays inside the slides and tolerates an unmeasured width", () => {
    expect(carouselIndexAt(-50, 375, 35)).toBe(0);
    expect(carouselIndexAt(99999, 375, 35)).toBe(34);
    expect(carouselIndexAt(100, 0, 35)).toBe(0);
  });

  it("keeps full content only for the slides near the open one", () => {
    expect(isNearSlide(5, 5)).toBe(true);
    expect(isNearSlide(7, 5)).toBe(true);
    expect(isNearSlide(8, 5)).toBe(false);
    expect(isNearSlide(2, 5)).toBe(false);
  });
});
