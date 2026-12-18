import { Explorer } from "./Explorer.tsx";
import { graphLoadingScreen } from "./loading.ts";
import { mountGraphIsland } from "./mount-island.tsx";
import { startExplorer } from "./store.ts";

/**
 * Fetches the language's graph data and mounts the explorer into `container` (its `data-src` names the JSON).
 * The server-rendered placeholder stays in the graph stage until the graph draws or fails.
 */
export async function mountExplorer(container: HTMLElement, screen: HTMLElement) {
  const loading = graphLoadingScreen(screen);
  const src = container.dataset["src"];
  if (!src) return loading.finish();
  try {
    const mounted = await mountGraphIsland(container, src, async (data) => {
      loading.advance("data");
      // Three.js's chunk is not fetched here: the explorer mounts the panel-ready page at once and
      // brings the graph in when the browser goes idle (see Explorer), so it never blocks first paint.
      // The bar only claims "graph-code" once that fetch actually starts (onGraphLoading).
      startExplorer(data.order);
      return <Explorer data={data} onGraphSettled={loading.finish} onGraphLoading={() => loading.advance("graph-code")} />;
    });
    if (!mounted) loading.finish(); // the accessible text list still works without the graph
  } catch {
    loading.finish();
  }
}
