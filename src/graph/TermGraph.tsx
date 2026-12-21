import { useMemo } from "react";
import { GraphCanvas } from "./GraphCanvas.tsx";
import { termGraph } from "./term-graph.ts";
import type { GraphData } from "./types.ts";

interface Props {
  data: GraphData;
  slug: string;
  /** Where to go when a neighbour is chosen: the Term's own page. */
  onOpen(href: string): void;
  onUnavailable(): void;
}

/** The small graph on a Term page: the Term and its direct Connections, coloured by Section, same renderer as the home graph. */
export function TermGraph({ data, slug, onOpen, onUnavailable }: Props) {
  const graph = useMemo(() => termGraph(data, slug), [data, slug]);
  const highlight = useMemo(() => new Set([slug]), [slug]);
  if (!graph) return null;
  return (
    <GraphCanvas
      layout={graph.layout}
      names={graph.names}
      colours={graph.colours}
      label={data.ui.termGraphLabel}
      hint={data.ui.termGraphHint}
      autoRotate={false}
      selected={null}
      highlight={highlight}
      colourBySection
      onSelect={(next) => {
        const href = next === slug ? undefined : data.nodes.find((node) => node.slug === next)?.pageHref;
        if (href) onOpen(href);
      }}
      onUnavailable={onUnavailable}
    />
  );
}
