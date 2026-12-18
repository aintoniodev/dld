import { useEffect, useRef } from "react";
import type { GraphLayout } from "./layout3d.ts";
import { browserAdaptiveSettings } from "./adaptive.ts";
import { createScene, type GraphScene, type SceneState } from "./scene.ts";

interface Props extends SceneState {
  layout: GraphLayout;
  /** Term slug → name, drawn beside each node. */
  names: Readonly<Record<string, string>>;
  /** Section slug → CSS colour, used while `colourBySection`. */
  colours: Readonly<Record<string, string>>;
  /** Accessible name and description of the graph as a whole. */
  label: string;
  hint: string;
  autoRotate?: boolean;
  onSelect(slug: string): void;
  /** Called once the scene is built and showing. */
  onReady?(): void;
  /** Called once if the browser can't make a WebGL context. The caller falls back to the text list. */
  onUnavailable?(): void;
}

/**
 * Draws a layout as a 3D scene the reader can drag to rotate; clicking a node reports it through `onSelect`.
 * Used for the home graph and, later, for the small graph on a Term page. The scene is built once per layout;
 * later prop changes (selection, search highlight, colours) update it in place.
 */
export function GraphCanvas({ layout, names, colours, label, hint, autoRotate, onSelect, onReady, onUnavailable, selected, highlight, colourBySection }: Props) {
  const container = useRef<HTMLDivElement>(null);
  const scene = useRef<GraphScene | null>(null);
  // Latest values for the effect that builds the scene, without rebuilding it when they change.
  const latest = useRef({ onSelect, onReady, onUnavailable, state: { selected, highlight, colourBySection } });
  latest.current = { onSelect, onReady, onUnavailable, state: { selected, highlight, colourBySection } };

  useEffect(() => {
    const element = container.current;
    if (!element) return;
    try {
      scene.current = createScene(element, {
        layout,
        names,
        colours,
        autoRotate,
        adaptive: browserAdaptiveSettings(),
        onSelect: (slug) => latest.current.onSelect(slug),
      });
    } catch {
      latest.current.onUnavailable?.();
      return;
    }
    scene.current.update(latest.current.state);
    latest.current.onReady?.();
    return () => {
      scene.current?.dispose();
      scene.current = null;
    };
  }, [layout, names, colours, autoRotate]);

  useEffect(() => {
    scene.current?.update({ selected, highlight, colourBySection });
  }, [selected, highlight, colourBySection]);

  return <div className="graph" role="group" aria-label={label} aria-description={hint} ref={container} tabIndex={-1} />;
}
