import { describe, expect, it } from "vitest";
import { layoutGraph, neighbourhood } from "../src/graph/layout3d.ts";
import type { GraphConnection, GraphNode } from "../src/graph/types.ts";

// A small dictionary: a hub (attention) in one Section, a leaf (dropout) and an isolated Term.
const sections = ["fundamentals", "regularization", "attention"];
const nodes: GraphNode[] = [
  { slug: "softmax", name: "Softmax", section: "fundamentals", degree: 1, pageHref: "/terms/softmax/" },
  { slug: "logit", name: "Logit", section: "fundamentals", degree: 1, pageHref: "/terms/logit/" },
  { slug: "dropout", name: "Dropout", section: "regularization", degree: 1, pageHref: "/terms/dropout/" },
  { slug: "overfitting", name: "Overfitting", section: "regularization", degree: 1, pageHref: "/terms/overfitting/" },
  { slug: "isolated", name: "Isolated", section: "regularization", degree: 0, pageHref: "/terms/isolated/" },
  { slug: "attention", name: "Attention", section: "attention", degree: 4, pageHref: "/terms/attention/" },
  { slug: "transformer", name: "Transformer", section: "attention", degree: 1, pageHref: "/terms/transformer/" },
];
const connections: GraphConnection[] = [
  { source: "attention", target: "softmax" },
  { source: "attention", target: "dropout" },
  { source: "attention", target: "logit" },
  { source: "attention", target: "transformer" },
  { source: "dropout", target: "overfitting" },
];

const distance = (a: readonly number[], b: readonly number[]) => Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!);
const bySlug = (layout: ReturnType<typeof layoutGraph>) => new Map(layout.nodes.map((node) => [node.slug, node]));

describe("node size", () => {
  it("is 2.2 for a Term with no Connections and 8.7 for the most connected Term", () => {
    const layout = bySlug(layoutGraph(nodes, connections, sections));
    expect(layout.get("isolated")?.radius).toBeCloseTo(2.2, 5);
    expect(layout.get("attention")?.radius).toBeCloseTo(8.7, 5);
  });

  it("grows with the number of Connections", () => {
    const withTwo: GraphNode[] = [...nodes, { slug: "pair", name: "Pair", section: "attention", degree: 2, pageHref: "/terms/pair/" }];
    const layout = bySlug(layoutGraph(withTwo, connections, sections));
    const radii = [0, 1, 2, 4].map((degree) => layout.get(degree === 0 ? "isolated" : degree === 1 ? "softmax" : degree === 2 ? "pair" : "attention")!.radius);
    expect(radii).toEqual([...radii].sort((a, b) => a - b));
    expect(new Set(radii).size).toBe(4);
  });

  it("does not divide by zero when no Term has a Connection", () => {
    const lonely = nodes.map((node) => ({ ...node, degree: 0 }));
    for (const node of layoutGraph(lonely, [], sections).nodes) expect(node.radius).toBeCloseTo(2.2, 5);
  });
});

describe("Section clusters", () => {
  it("puts every Term inside its own Section's cluster", () => {
    const layout = layoutGraph(nodes, connections, sections);
    const clusters = new Map(layout.clusters.map((cluster) => [cluster.section, cluster]));
    for (const node of layout.nodes) {
      const cluster = clusters.get(node.section)!;
      expect(distance(node.position, cluster.centre) + node.radius).toBeLessThanOrEqual(cluster.radius + 1e-9);
    }
  });

  it("keeps clusters apart so no Term is inside another Section's cluster", () => {
    const layout = layoutGraph(nodes, connections, sections);
    for (const node of layout.nodes) {
      for (const cluster of layout.clusters.filter((candidate) => candidate.section !== node.section)) {
        expect(distance(node.position, cluster.centre)).toBeGreaterThan(cluster.radius);
      }
    }
  });

  it("gives one cluster per Section that has Terms", () => {
    const layout = layoutGraph(nodes.filter((node) => node.section !== "regularization"), connections, sections);
    expect(layout.clusters.map((cluster) => cluster.section)).toEqual(["fundamentals", "attention"]);
  });

  it("does not let Terms of one Section overlap", () => {
    const layout = layoutGraph(nodes, connections, sections);
    for (const a of layout.nodes) {
      for (const b of layout.nodes) {
        if (a.slug < b.slug) expect(distance(a.position, b.position)).toBeGreaterThan(a.radius + b.radius);
      }
    }
  });
});

describe("determinism", () => {
  it("gives the same layout for the same input", () => {
    expect(layoutGraph(nodes, connections, sections)).toEqual(layoutGraph(nodes, connections, sections));
  });

  it("does not depend on the order the Terms and Connections arrive in", () => {
    const shuffled = layoutGraph([...nodes].reverse(), [...connections].reverse(), sections);
    const original = layoutGraph(nodes, connections, sections);
    expect(bySlug(shuffled)).toEqual(bySlug(original));
  });

  it("returns every Connection once, between Terms that exist", () => {
    const layout = layoutGraph(nodes, connections, sections);
    expect(layout.connections).toHaveLength(connections.length);
    const slugs = new Set(layout.nodes.map((node) => node.slug));
    for (const connection of layout.connections) expect([slugs.has(connection.source), slugs.has(connection.target)]).toEqual([true, true]);
  });
});

describe("neighbourhood", () => {
  it("is the Term and exactly its direct Connections", () => {
    const hood = neighbourhood({ nodes, connections }, "attention");
    expect(hood.nodes.map((node) => node.slug).sort()).toEqual(["attention", "dropout", "logit", "softmax", "transformer"]);
    expect(hood.connections).toHaveLength(4);
    for (const connection of hood.connections) expect([connection.source, connection.target]).toContain("attention");
  });

  it("follows a Connection in either direction", () => {
    // `softmax` is only the target of its Connection.
    expect(neighbourhood({ nodes, connections }, "softmax").nodes.map((node) => node.slug).sort()).toEqual(["attention", "softmax"]);
  });

  it("does not reach two hops away", () => {
    const hood = neighbourhood({ nodes, connections }, "dropout");
    expect(hood.nodes.map((node) => node.slug).sort()).toEqual(["attention", "dropout", "overfitting"]);
  });

  it("is just the Term when it has no Connections, and empty for an unknown Term", () => {
    expect(neighbourhood({ nodes, connections }, "isolated").nodes.map((node) => node.slug)).toEqual(["isolated"]);
    expect(neighbourhood({ nodes, connections }, "nope")).toEqual({ nodes: [], connections: [] });
  });

  it("can itself be laid out for a small graph", () => {
    const layout = layoutGraph(neighbourhood({ nodes, connections }, "attention").nodes, neighbourhood({ nodes, connections }, "attention").connections, sections);
    expect(layout.nodes).toHaveLength(5);
  });
});

describe("twelve Sections, some of them empty", () => {
  const twelve = [
    "fundamentals", "training-optimization", "regularization", "architectures", "attention-transformers", "generative-models",
    "representations-embeddings", "evaluation", "statistics-inference", "decision-search", "vision-imaging", "visualization-interaction",
  ];
  const spread: GraphNode[] = twelve.map((section, i) => ({ slug: `term-${i}`, name: `Term ${i}`, section, degree: 0, pageHref: `/terms/term-${i}/` }));

  it("gives one non-overlapping cluster to each Section that has Terms", () => {
    const layout = layoutGraph(spread, [], twelve);
    expect(layout.clusters.map((cluster) => cluster.section)).toEqual(twelve);
    for (const a of layout.clusters) {
      for (const b of layout.clusters) {
        if (a.section < b.section) expect(distance(a.centre, b.centre)).toBeGreaterThan(a.radius + b.radius);
      }
    }
  });

  it("packs them into a ball centred on the origin, without a big hole in the middle", () => {
    const sizes = [6, 7, 4, 2, 6, 35, 35, 17, 2, 34];
    const nodes = sizes.flatMap((size, s) => Array.from({ length: size }, (_, i) => ({ slug: `t-${s}-${i}`, section: `s-${s}`, degree: i % 5 })));
    const layout = layoutGraph(nodes, [], sizes.map((_, s) => `s-${s}`));
    const biggest = Math.max(...layout.clusters.map((cluster) => cluster.radius));
    expect(layout.extent).toBeLessThan(biggest * 2.6);
    for (let axis = 0; axis < 3; axis++) {
      const along = layout.nodes.map((node) => node.position[axis]!);
      expect(Math.abs(Math.max(...along) + Math.min(...along)) / 2).toBeLessThan(layout.extent * 0.35);
    }
  });

  it("skips the empty ones and keeps the order of the rest", () => {
    const populated = spread.filter((_, i) => i % 3 === 0);
    const layout = layoutGraph(populated, [], twelve);
    expect(layout.clusters.map((cluster) => cluster.section)).toEqual(populated.map((node) => node.section));
  });

  it("lays out an empty dictionary without failing", () => {
    expect(layoutGraph([], [], twelve)).toMatchObject({ nodes: [], clusters: [], connections: [] });
  });
});
