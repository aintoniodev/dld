// Force-directed layout of the Terms (d3-force). Knows nothing about React or the DOM:
// it moves node objects and reports each tick.
import { forceCollide, forceLink, forceManyBody, forceSimulation, forceX, forceY, type Simulation } from "d3-force";
import { nodeRadius } from "./model.ts";
import type { GraphConnection, GraphNode } from "./types.ts";

export interface LayoutNode {
  slug: string;
  radius: number;
  /** Half the label's width, so the label stays inside the graph. */
  labelHalf: number;
  x: number;
  y: number;
}

export interface Layout {
  nodes: LayoutNode[];
  connections: { source: LayoutNode; target: LayoutNode }[];
  resize(width: number, height: number): void;
  stop(): void;
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const LABEL_HEIGHT = 18;

export function createLayout(
  graphNodes: readonly GraphNode[],
  graphConnections: readonly GraphConnection[],
  size: { width: number; height: number },
  options: { animate: boolean; onTick: () => void },
): Layout {
  // Deterministic spiral start (same layout on every load), spread wide enough for forces to untangle.
  const nodes: LayoutNode[] = graphNodes.map((node, i) => ({
    slug: node.slug,
    radius: nodeRadius(node.degree),
    labelHalf: node.name.length * 3.2,
    x: size.width / 2 + 14 * Math.sqrt(i + 0.5) * Math.cos(i * 2.399963),
    y: size.height / 2 + 14 * Math.sqrt(i + 0.5) * Math.sin(i * 2.399963),
  }));
  const bySlug = new Map(nodes.map((node) => [node.slug, node]));
  const connections = graphConnections.flatMap(({ source, target }) => {
    const a = bySlug.get(source);
    const b = bySlug.get(target);
    return a && b ? [{ source: a, target: b }] : [];
  });

  let { width, height } = size;
  const simulation: Simulation<LayoutNode, undefined> = forceSimulation(nodes)
    .force("link", forceLink<LayoutNode, { source: LayoutNode; target: LayoutNode }>(connections).strength(0.5))
    .force("charge", forceManyBody())
    .force("collide", forceCollide<LayoutNode>().iterations(2))
    .force("x", forceX().strength(0.035))
    .force("y", forceY().strength(0.06));

  function configure() {
    const scale = Math.min(width, height);
    (simulation.force("link") as ReturnType<typeof forceLink>).distance(clamp(scale / 6, 40, 110));
    (simulation.force("charge") as ReturnType<typeof forceManyBody>).strength(-clamp(scale * 0.9, 120, 520));
    (simulation.force("collide") as ReturnType<typeof forceCollide<LayoutNode>>).radius((n) => Math.max(n.radius + 6, n.labelHalf * 0.95));
    (simulation.force("x") as ReturnType<typeof forceX>).x(width / 2);
    (simulation.force("y") as ReturnType<typeof forceY>).y(height / 2);
  }

  function keepInside() {
    for (const node of nodes) {
      const sideX = Math.max(node.radius, node.labelHalf) + 4;
      node.x = clamp(node.x, sideX, Math.max(sideX, width - sideX));
      node.y = clamp(node.y, node.radius + 4, Math.max(node.radius + 4, height - node.radius - LABEL_HEIGHT));
    }
  }

  function settle(maxTicks: number) {
    for (let i = 0; i < maxTicks && simulation.alpha() > simulation.alphaMin(); i++) {
      simulation.tick();
      keepInside();
    }
  }

  configure();
  simulation.stop();
  simulation.on("tick", () => {
    keepInside();
    options.onTick();
  });
  // Start from a roughly settled layout so the first paint is already a graph, not a pile of nodes.
  settle(options.animate ? 60 : 400);
  options.onTick();
  if (options.animate) simulation.restart();

  return {
    nodes,
    connections,
    resize(newWidth, newHeight) {
      width = newWidth;
      height = newHeight;
      configure();
      if (options.animate) {
        simulation.alpha(0.4).restart();
      } else {
        simulation.alpha(1);
        settle(400);
        options.onTick();
      }
    },
    stop: () => simulation.stop(),
  };
}
