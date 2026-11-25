// The small graph on a Term page: the Term and its direct Connections, laid out by the same pure code as the home graph.
import { layoutGraph, neighbourhood, type GraphLayout } from "./layout3d.ts";
import { sectionColours } from "./sections.ts";
import type { GraphData } from "./types.ts";

export interface TermGraph {
  layout: GraphLayout;
  /** Term slug → name, drawn beside each node. */
  names: Record<string, string>;
  /** Section slug → CSS colour. */
  colours: Record<string, string>;
}

/** The Term's neighbourhood ready to draw, or null when it has no Connections (a lone node is not worth a graph). */
export function termGraph(data: Pick<GraphData, "nodes" | "connections" | "sections">, slug: string): TermGraph | null {
  const hood = neighbourhood(data, slug);
  if (hood.nodes.length < 2) return null;
  return {
    layout: layoutGraph(hood.nodes, hood.connections, data.sections),
    names: Object.fromEntries(hood.nodes.map((node) => [node.slug, node.name])),
    colours: sectionColours(data.sections),
  };
}
