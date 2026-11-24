import { createRoot } from "react-dom/client";
import { Explorer } from "./Explorer.tsx";
import { startExplorer } from "./store.ts";
import type { GraphData } from "./types.ts";

/** Fetches the language's graph data and mounts the explorer into `container` (its `data-src` names the JSON). */
export async function mountExplorer(container: HTMLElement) {
  const src = container.dataset["src"];
  if (!src) return;
  const response = await fetch(src);
  if (!response.ok) return; // the accessible text list still works without the graph
  const data = (await response.json()) as GraphData;
  startExplorer(data.order);
  createRoot(container).render(<Explorer data={data} />);
}
