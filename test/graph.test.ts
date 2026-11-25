import { describe, expect, it } from "vitest";
import { adjacentSlug, connectionId, emphasis, nodeRadius, positionOf } from "../src/graph/model.ts";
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
});

describe("node size", () => {
  it("grows with the number of Connections, but never below a tappable minimum", () => {
    expect(nodeRadius(0)).toBeGreaterThanOrEqual(6);
    expect(nodeRadius(8)).toBeGreaterThan(nodeRadius(2));
    expect(nodeRadius(2)).toBeGreaterThan(nodeRadius(0));
  });

  it("is capped so a hub Term cannot swallow the graph", () => {
    expect(nodeRadius(500)).toBeLessThanOrEqual(24);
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
