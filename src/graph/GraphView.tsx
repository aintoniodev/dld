import { useMemo } from "react";
import { GraphCanvas } from "./GraphCanvas.tsx";
import { layoutGraph } from "./layout3d.ts";
import type { GraphData } from "./types.ts";

interface Props {
  data: GraphData;
  selected: string | null;
  highlight: ReadonlySet<string> | null;
  /** Section slug → CSS colour; used only while `colourBySection`. */
  colours: Readonly<Record<string, string>>;
  colourBySection: boolean;
  onSelect(slug: string): void;
  onReady(): void;
  onUnavailable(): void;
}

/** The home page's graph: every Term as a node in 3D, grouped by Section, every Connection as a line. */
export function GraphView({ data, selected, highlight, colours, colourBySection, onSelect, onReady, onUnavailable }: Props) {
  const layout = useMemo(() => layoutGraph(data.nodes, data.connections, data.sections), [data]);
  const names = useMemo(() => Object.fromEntries(data.nodes.map((node) => [node.slug, node.name])), [data]);
  return (
    <GraphCanvas
      layout={layout}
      names={names}
      colours={colours}
      label={data.ui.graphLabel}
      hint={data.ui.graphHint}
      selected={selected}
      highlight={highlight}
      colourBySection={colourBySection}
      onSelect={onSelect}
      onReady={onReady}
      onUnavailable={onUnavailable}
    />
  );
}
