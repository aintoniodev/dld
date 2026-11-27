import { useCallback, useEffect, useLayoutEffect, useRef } from "react";
import { carouselIndexAt, isNearSlide } from "./model.ts";
import { followTermLinks, panelTint, TermPanelSheet } from "./TermPanelSheet.tsx";
import type { GraphData } from "./types.ts";

/** How long the scroll must rest before we treat the slide it came to rest on as the reader's choice. */
const SETTLE_MS = 120;

interface Props {
  data: GraphData;
  slug: string;
  closing: boolean;
  onOpen(slug: string): void;
  onClose(): void;
}

/**
 * The phone's panel: one slide per Term in Section order, a CSS scroll-snap row the reader swipes through.
 * The open Term (`slug`) and the scroll position follow each other: a swipe that comes to rest on another slide opens
 * that Term (and so the URL), and a Term opened any other way (pager, link, back button) is scrolled into view.
 * Only the slides near the open one hold their content; the rest are empty shells that keep the row the right length.
 */
export function PanelCarousel({ data, slug, closing, onOpen, onClose }: Props) {
  const root = useRef<HTMLElement>(null);
  const index = data.order.indexOf(slug);
  const openIndex = useRef(index);
  openIndex.current = index;
  const touching = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const placed = useRef(false);

  const settle = useCallback(() => {
    const row = root.current;
    if (!row || row.inert || touching.current) return; // a finger on the glass is still choosing
    const landed = carouselIndexAt(row.scrollLeft, row.clientWidth, data.order.length);
    const target = data.order[landed];
    if (target !== undefined && landed !== openIndex.current) onOpen(target);
  }, [data.order, onOpen]);

  const settleSoon = useCallback(() => {
    clearTimeout(timer.current);
    timer.current = setTimeout(settle, SETTLE_MS);
  }, [settle]);
  useEffect(() => () => clearTimeout(timer.current), []);

  // Bring the open Term's slide into view: at once on first show, far jumps and under reduced motion; gliding for a neighbour.
  useLayoutEffect(() => {
    const row = root.current;
    if (!row || index < 0) return;
    const target = index * row.clientWidth;
    const first = !placed.current;
    placed.current = true;
    if (Math.abs(row.scrollLeft - target) < 2) return;
    const near = Math.abs(index - carouselIndexAt(row.scrollLeft, row.clientWidth, data.order.length)) <= 1;
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    row.scrollTo({ left: target, behavior: first || calm || !near ? "auto" : "smooth" });
  }, [index, data.order.length]);

  // Turning the phone changes the slide width; stay on the open Term.
  useEffect(() => {
    const row = root.current;
    if (!row) return;
    const observer = new ResizeObserver(() => row.scrollTo({ left: openIndex.current * row.clientWidth, behavior: "auto" }));
    observer.observe(row);
    return () => observer.disconnect();
  }, []);

  // The native end-of-scroll event settles at once where the browser has it; the timer covers the rest.
  useEffect(() => {
    const row = root.current;
    row?.addEventListener("scrollend", settle);
    return () => row?.removeEventListener("scrollend", settle);
  }, [settle]);

  if (index < 0) return null;
  return (
    <aside
      className="carousel"
      data-panel
      data-closing={closing || undefined}
      inert={closing}
      aria-label={data.ui.panelLabel}
      ref={root}
      tabIndex={-1}
      onScroll={settleSoon}
      onTouchStart={() => {
        touching.current = true;
      }}
      onTouchEnd={() => {
        touching.current = false;
        settleSoon();
      }}
      onTouchCancel={() => {
        touching.current = false;
        settleSoon();
      }}
    >
      {data.order.map((other, position) => {
        const open = position === index;
        return (
          <div
            className="panel"
            key={other}
            style={panelTint(data, other)}
            aria-hidden={open ? undefined : true}
            inert={!open}
            onClick={open ? followTermLinks(onOpen) : undefined}
          >
            {isNearSlide(position, index) && <TermPanelSheet data={data} slug={other} onOpen={onOpen} onClose={onClose} />}
          </div>
        );
      })}
    </aside>
  );
}
