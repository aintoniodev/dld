import type { ReactNode } from "react";
import { createRoot } from "react-dom/client";
import type { GraphData } from "./types.ts";

/**
 * The steps both graph mounts share: fetch the language's graph data from `src`, let `build` turn it into the element to
 * show (or `null` for nothing), and render that into `container`. Resolves to whether anything was rendered; a failed
 * response renders nothing, since every page keeps its plain text and links without the graph.
 */
export async function mountGraphIsland(
  container: HTMLElement,
  src: string,
  build: (data: GraphData) => ReactNode | Promise<ReactNode>,
): Promise<boolean> {
  const response = await fetch(src);
  if (!response.ok) return false;
  const element = await build((await response.json()) as GraphData);
  if (!element) return false;
  createRoot(container).render(element);
  return true;
}
