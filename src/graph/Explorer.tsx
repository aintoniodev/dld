import { useEffect, useRef, useSyncExternalStore } from "react";
import { GraphView } from "./GraphView.tsx";
import { adjacentSlug } from "./model.ts";
import { closeTerm, getExplorerState, openTerm, subscribeToExplorer } from "./store.ts";
import { TermPanel } from "./TermPanel.tsx";
import type { GraphData } from "./types.ts";

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));

/** The main view: the graph, and beside it (or over it, on a phone) the open Term's panel. */
export function Explorer({ data }: { data: GraphData }) {
  const { selected, highlight } = useSyncExternalStore(subscribeToExplorer, getExplorerState);
  const root = useRef<HTMLDivElement>(null);
  const lastOpened = useRef<string | null>(null);

  // Keyboard: ←/→ browse Terms in dictionary order, Esc closes.
  useEffect(() => {
    if (!selected) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || isTyping(event.target)) return;
      if (event.key === "Escape") closeTerm();
      else if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
        const target = adjacentSlug(data.order, selected, event.key === "ArrowRight" ? 1 : -1);
        if (target) {
          event.preventDefault();
          openTerm(target);
        }
      }
    };
    addEventListener("keydown", onKeyDown);
    return () => removeEventListener("keydown", onKeyDown);
  }, [selected, data.order]);

  // Focus: into the panel when it opens, back to the Term's node when it closes.
  useEffect(() => {
    if (selected && !lastOpened.current) root.current?.querySelector<HTMLElement>(".panel")?.focus({ preventScroll: true });
    if (!selected && lastOpened.current) {
      root.current?.querySelector<SVGElement>(`[data-term="${lastOpened.current}"]`)?.focus({ preventScroll: true });
    }
    lastOpened.current = selected;
  }, [selected]);

  // The language toggle is a plain link; keep the open Term in it so switching language keeps the entry open.
  useEffect(() => {
    for (const link of document.querySelectorAll<HTMLAnchorElement>("a[data-language]")) {
      const base = (link.dataset["baseHref"] ??= link.getAttribute("href") ?? "");
      const url = new URL(base, location.href);
      if (selected) url.searchParams.set("term", selected);
      link.setAttribute("href", url.pathname + url.search + url.hash);
    }
  }, [selected]);

  return (
    <div className={selected ? "explorer has-panel" : "explorer"} ref={root}>
      <GraphView data={data} selected={selected} highlight={highlight} onSelect={openTerm} />
      {selected && <TermPanel data={data} slug={selected} onOpen={openTerm} onClose={closeTerm} />}
    </div>
  );
}
