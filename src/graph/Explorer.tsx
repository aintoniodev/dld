import { lazy, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { syncLanguageLinks } from "../site/language-links.ts";
import { adjacentSlug } from "./model.ts";
import { pagePreferences } from "./preferences.ts";
import { sectionColours } from "./sections.ts";
import { sounds } from "./sounds.ts";
import { useArrowHint } from "./useArrowHint.ts";
import { closeTerm, getExplorerState, openTerm, subscribeToExplorer } from "./store.ts";
import { Toolbar } from "./Toolbar.tsx";
import { PanelCarousel } from "./PanelCarousel.tsx";
import { TermPanel } from "./TermPanel.tsx";
import { whenIdle } from "./adaptive.ts";
import { useNarrowScreen } from "./useNarrowScreen.ts";
import type { GraphData } from "./types.ts";

// Three.js is big: it loads as its own chunk, after the page and the panel are already usable.
const GraphView = lazy(() => import("./GraphView.tsx").then((module) => ({ default: module.GraphView })));

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));

/** The main view: the full-screen graph, and the open Term's panel sliding in over it. `onGraphSettled` fires once the graph is drawn, or known to be unavailable. */
export function Explorer({ data, onGraphSettled, onGraphLoading }: { data: GraphData; onGraphSettled?(): void; onGraphLoading?(): void }) {
  const { selected, highlight } = useSyncExternalStore(subscribeToExplorer, getExplorerState);
  const preferences = useSyncExternalStore(pagePreferences().subscribe, pagePreferences().get);
  const colours = useMemo(() => sectionColours(data.sections), [data.sections]);
  // False when the browser can't make a WebGL context: the graph goes away and the text list is the way in.
  const [graphAvailable, setGraphAvailable] = useState(true);
  // Three.js (the graph's chunk) loads only after the page itself has loaded and the browser is idle,
  // so its download and parse never delay the first paint or the panel.
  const [graphWarm, setGraphWarm] = useState(false);
  useEffect(() => {
    let cancelIdle = () => {};
    let timer: ReturnType<typeof setTimeout> | undefined;
    const start = () => {
      // A breath after `load`, then idle: the chunk's download and parse must not sit on top of the
      // first paint (the loading title is the LCP element) or of the panel becoming usable. The
      // loading screen is all the reader sees meanwhile, so the breath stays short.
      timer = setTimeout(() => {
        cancelIdle = whenIdle(() => {
          onGraphLoading?.();
          setGraphWarm(true);
        });
      }, 1500);
    };
    if (document.readyState === "complete") start();
    else window.addEventListener("load", start, { once: true });
    return () => {
      window.removeEventListener("load", start);
      clearTimeout(timer);
      cancelIdle();
    };
  }, []);
  const root = useRef<HTMLDivElement>(null);
  const lastOpened = useRef<string | null>(null);
  const narrow = useNarrowScreen();
  const [shown, setShown] = useState(selected);
  if (selected && shown !== selected) setShown(selected);
  const closing = !selected && shown !== null;

  // How much of the graph the panel hides, so the open Term is centred in the part still showing.
  const [panelWidth, setPanelWidth] = useState(0);
  useLayoutEffect(() => {
    const measure = () => setPanelWidth(selected && !narrow ? (root.current?.querySelector<HTMLElement>("[data-panel]")?.offsetWidth ?? 0) : 0);
    measure();
    addEventListener("resize", measure);
    return () => removeEventListener("resize", measure);
  }, [selected, shown, narrow]);

  useEffect(() => {
    if (!closing) return;
    let current = true;
    const exit = root.current?.querySelector("[data-panel]")?.getAnimations() ?? [];
    void Promise.allSettled(exit.map((animation) => animation.finished)).then(() => {
      if (current) setShown(null);
    });
    return () => {
      current = false;
    };
  }, [closing, narrow]);
  const arrowHint = useArrowHint(selected !== null && !narrow); // there are no arrow keys on a phone

  // Keyboard: ←/→ browse Terms in dictionary order, Esc closes.
  useEffect(() => {
    if (!selected) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || isTyping(event.target)) return;
      if (document.querySelector("dialog[open]")) return; // the About panel owns Esc and the arrows while it is open
      if (event.key === "Escape") closeTerm();
      else if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
        arrowHint.dismiss();
        const target = adjacentSlug(data.order, selected, event.key === "ArrowRight" ? 1 : -1);
        if (target) {
          event.preventDefault();
          openTerm(target);
        }
      }
    };
    addEventListener("keydown", onKeyDown);
    return () => removeEventListener("keydown", onKeyDown);
  }, [selected, data.order, arrowHint.dismiss]);

  // A sound when the open Term changes: selecting one, moving to another, or closing. Not on load: a deep link isn't a reader action.
  const heardTerm = useRef(selected);
  useEffect(() => {
    if (heardTerm.current === selected) return;
    const before = heardTerm.current;
    heardTerm.current = selected;
    sounds.play(!selected ? "close" : before ? "move" : "select");
  }, [selected]);

  // Focus: into the panel when it opens, back to the graph when it closes (the nodes themselves aren't focusable).
  // A reader typing in the search field keeps the focus: Enter opens the top result and Esc still works from there.
  useEffect(() => {
    const typing = isTyping(document.activeElement);
    if (selected && !lastOpened.current && !typing) root.current?.querySelector<HTMLElement>("[data-panel]")?.focus({ preventScroll: true });
    if (!selected && lastOpened.current && !typing) {
      root.current?.querySelector<HTMLElement>(".graph")?.focus({ preventScroll: true });
    }
    lastOpened.current = selected;
  }, [selected]);

  // The language toggle is a plain link; keep the open Term (and the search) in it so switching language keeps them.
  useEffect(() => syncLanguageLinks(), [selected]);

  return (
    <div
      className={`explorer${selected ? " has-panel" : ""}${preferences.colourBySection ? " by-section" : ""}${graphAvailable ? "" : " no-graph"}`}
      ref={root}
    >
      <Toolbar data={data} preferences={preferences} />
      {graphAvailable && graphWarm && (
        <Suspense fallback={null}>
          <GraphView
            data={data}
            selected={selected}
            highlight={highlight}
            colours={colours}
            colourBySection={preferences.colourBySection}
            coveredRight={panelWidth}
            onSelect={openTerm}
            onClear={closeTerm}
            onReady={() => onGraphSettled?.()}
            onUnavailable={() => {
              setGraphAvailable(false);
              onGraphSettled?.();
            }}
          />
        </Suspense>
      )}
      {shown && !narrow && <TermPanel data={data} slug={shown} closing={closing} hint={arrowHint.visible} onOpen={openTerm} onClose={closeTerm} />}
      {shown && narrow && <PanelCarousel data={data} slug={shown} closing={closing} onOpen={openTerm} onClose={closeTerm} />}
    </div>
  );
}
