import { describe, expect, it } from "vitest";
import { termGraph } from "../src/graph/term-graph.ts";
import type { GraphConnection, GraphNode } from "../src/graph/types.ts";

const sections = ["fundamentals", "regularization", "attention"];
const nodes: GraphNode[] = [
  { slug: "softmax", name: "Softmax", section: "fundamentals", degree: 1, pageHref: "/terms/softmax/" },
  { slug: "dropout", name: "Dropout", section: "regularization", degree: 2, pageHref: "/terms/dropout/" },
  { slug: "overfitting", name: "Overfitting", section: "regularization", degree: 1, pageHref: "/terms/overfitting/" },
  { slug: "isolated", name: "Isolated", section: "regularization", degree: 0, pageHref: "/terms/isolated/" },
  { slug: "attention", name: "Attention", section: "attention", degree: 2, pageHref: "/terms/attention/" },
];
const connections: GraphConnection[] = [
  { source: "attention", target: "softmax" },
  { source: "attention", target: "dropout" },
  { source: "dropout", target: "overfitting" },
];
const data = { nodes, connections, sections };

describe("termGraph", () => {
  it("draws the Term and exactly its direct Connections", () => {
    const small = termGraph(data, "attention");
    expect(small?.layout.nodes.map((node) => node.slug).sort()).toEqual(["attention", "dropout", "softmax"]);
    expect(small?.layout.connections).toHaveLength(2);
  });

  it("does not reach two hops away", () => {
    expect(termGraph(data, "softmax")?.layout.nodes.map((node) => node.slug).sort()).toEqual(["attention", "softmax"]);
  });

  it("names every node it draws", () => {
    expect(termGraph(data, "attention")?.names).toEqual({ attention: "Attention", dropout: "Dropout", softmax: "Softmax" });
  });

  it("gives each Section a colour", () => {
    expect(Object.keys(termGraph(data, "attention")?.colours ?? {}).sort()).toEqual([...sections].sort());
  });

  it("has nothing to draw for a Term with no Connections, or an unknown Term", () => {
    expect(termGraph(data, "isolated")).toBeNull();
    expect(termGraph(data, "nope")).toBeNull();
  });
});
