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
  onClear?(): void;
  /** Labels of the zoom buttons; without them there are none. */
  zoomLabels?: { zoom: string; zoomIn: string; zoomOut: string; resetView: string };
  /** Called once the scene is built and showing. */
  onReady?(): void;
  /** Called once if the browser can't make a WebGL context. The caller falls back to the text list. */
  onUnavailable?(): void;
}

/** How much closer one press of the zoom button brings the graph. */
const ZOOM_STEP = 1.5;

const Icon = ({ path }: { path: string }) => (
  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    <path d={path} />
  </svg>
);

/**
 * Draws a layout as a 3D scene the reader can drag to rotate; clicking a node reports it through `onSelect`.
 * Used for the home graph and, later, for the small graph on a Term page. The scene is built once per layout;
 * later prop changes (selection, search highlight, colours) update it in place.
 */
export function GraphCanvas({ layout, names, colours, label, hint, autoRotate, onSelect, onClear, zoomLabels, onReady, onUnavailable, selected, highlight, colourBySection, coveredRight = 0 }: Props) {
  const container = useRef<HTMLDivElement>(null);
  const scene = useRef<GraphScene | null>(null);
  // Latest values for the effect that builds the scene, without rebuilding it when they change.
  const latest = useRef({ onSelect, onClear, onReady, onUnavailable, state: { selected, highlight, colourBySection, coveredRight } });
  latest.current = { onSelect, onClear, onReady, onUnavailable, state: { selected, highlight, colourBySection, coveredRight } };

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
        onClear: () => latest.current.onClear?.(),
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
    scene.current?.update({ selected, highlight, colourBySection, coveredRight });
  }, [selected, highlight, colourBySection, coveredRight]);

  return (
    <div className="graph" role="group" aria-label={label} aria-description={hint} ref={container} tabIndex={-1}>
      {zoomLabels && (
        <div className="graph-zoom" role="group" aria-label={zoomLabels.zoom}>
          <button type="button" aria-label={zoomLabels.zoomIn} title={zoomLabels.zoomIn} onClick={() => scene.current?.zoomBy(ZOOM_STEP)}>
            <Icon path="M12 5v14M5 12h14" />
          </button>
          <button type="button" aria-label={zoomLabels.zoomOut} title={zoomLabels.zoomOut} onClick={() => scene.current?.zoomBy(1 / ZOOM_STEP)}>
            <Icon path="M5 12h14" />
          </button>
          <button type="button" aria-label={zoomLabels.resetView} title={zoomLabels.resetView} onClick={() => scene.current?.resetView()}>
            <Icon path="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
          </button>
        </div>
      )}
    </div>
  );
}
