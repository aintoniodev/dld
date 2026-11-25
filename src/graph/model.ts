// Pure helpers for browsing the Terms and lighting up the graph. No DOM, no React.

/** The Term after (`delta` 1) or before (`delta` -1) `slug` in `order`, or undefined at either end. */
export function adjacentSlug(order: readonly string[], slug: string, delta: 1 | -1): string | undefined {
  const index = order.indexOf(slug);
  return index === -1 ? undefined : order[index + delta];
}

/** 1-based position of `slug` in `order`, e.g. 19 of 72. */
export function positionOf(order: readonly string[], slug: string): { position: number; total: number } {
  return { position: order.indexOf(slug) + 1, total: order.length };
}

/** The panel's counter, zero-padded to the width of the total (at least two digits): «07 / 35». */
export function formatPosition({ position, total }: { position: number; total: number }): string {
  return `${String(position).padStart(Math.max(2, String(total).length), "0")} / ${total}`;
}

/**
 * How a set of focused Terms (the open Term, or search matches) lights up the graph.
 * A Connection lights up when it touches a focused Term; the Term at its other end is "near".
 */
export function emphasis(
  focus: ReadonlySet<string>,
  connections: readonly { source: string; target: string }[],
): { near: Set<string>; connections: Set<string> } {
  const near = new Set<string>();
  const lit = new Set<string>();
  for (const { source, target } of connections) {
    if (!focus.has(source) && !focus.has(target)) continue;
    lit.add(connectionId(source, target));
    if (!focus.has(source)) near.add(source);
    if (!focus.has(target)) near.add(target);
  }
  return { near, connections: lit };
}

/** Stable id of an undirected Connection, `source--target`; also the `data-connection` attribute in the DOM. */
export function connectionId(source: string, target: string): string {
  return `${source}--${target}`;
}

/** The slide a horizontal snap carousel shows at `scrollLeft`: the one nearest to it, kept inside `count` slides of `width` each. */
export function carouselIndexAt(scrollLeft: number, width: number, count: number): number {
  if (width <= 0 || count <= 0) return 0;
  return Math.min(count - 1, Math.max(0, Math.round(scrollLeft / width)));
}

/** How many slides either side of the open one keep their full content, so a swipe always reveals a real Term. */
export const CAROUSEL_REACH = 2;

/** Whether the slide at `index` is close enough to the open one to be filled in. */
export function isNearSlide(index: number, open: number): boolean {
  return Math.abs(index - open) <= CAROUSEL_REACH;
}
