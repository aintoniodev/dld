import { createRoot } from "react-dom/client";
import { TermGraph } from "./TermGraph.tsx";
import { termGraph } from "./term-graph.ts";
import type { GraphData } from "./types.ts";

/**
 * Fetches the language's graph data and draws the Term's neighbourhood into `section` (its `data-src` names the JSON,
 * `data-slug` the Term). The section arrives hidden; it is shown only once there is a graph on screen, and hidden
 * again if WebGL is missing, so the "Connects to" links stay the way in.
 */
export async function mountTermGraph(section: HTMLElement) {
  const { src, slug } = section.dataset;
  const host = section.querySelector<HTMLElement>(".term-page-neighbours-graph");
  if (!src || !slug || !host) return;
  const response = await fetch(src);
  if (!response.ok) return;
  const data = (await response.json()) as GraphData;
  if (!termGraph(data, slug)) return;
  section.hidden = false; // the scene sizes itself from its container, so show it before drawing
  createRoot(host).render(
    <TermGraph
      data={data}
      slug={slug}
      onOpen={(href) => location.assign(href)}
      onUnavailable={() => {
        section.hidden = true;
      }}
    />,
  );
}
