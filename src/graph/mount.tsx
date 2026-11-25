import { createRoot } from "react-dom/client";
import { Explorer } from "./Explorer.tsx";
import { showLoadingScreen } from "./loading.ts";
import { startExplorer } from "./store.ts";
import type { GraphData } from "./types.ts";

/**
 * Fetches the language's graph data and mounts the explorer into `container` (its `data-src` names the JSON).
 * A loading screen covers the page meanwhile, until the graph is drawn or can't be (`data-title` and
 * `data-loading` give its words, so it shows before any data arrives).
 */
export async function mountExplorer(container: HTMLElement) {
  const src = container.dataset["src"];
  if (!src) return;
  const loading = showLoadingScreen(container.dataset["title"] ?? "", container.dataset["loading"] ?? "");
  try {
    const response = await fetch(src);
    if (!response.ok) return loading.finish(); // the accessible text list still works without the graph
    const data = (await response.json()) as GraphData;
    loading.advance("data");
    await import("./GraphView.tsx"); // Three.js's chunk; the explorer's lazy import then finds it already loaded
    loading.advance("graph-code");
    startExplorer(data.order);
    createRoot(container).render(<Explorer data={data} onGraphSettled={loading.finish} />);
  } catch {
    loading.finish();
  }
}
