// Pure helpers for browsing the Terms and sizing the graph's nodes. No DOM, no React.

/** The Term after (`delta` 1) or before (`delta` -1) `slug` in `order`, or undefined at either end. */
export function adjacentSlug(order: readonly string[], slug: string, delta: 1 | -1): string | undefined {
  const index = order.indexOf(slug);
  return index === -1 ? undefined : order[index + delta];
}

/** 1-based position of `slug` in `order`, e.g. 19 of 72. */
export function positionOf(order: readonly string[], slug: string): { position: number; total: number } {
  return { position: order.indexOf(slug) + 1, total: order.length };
}

const MIN_RADIUS = 7;
const MAX_RADIUS = 22;

/** Node radius in px: grows with the Term's number of Connections, within a tappable range. */
export function nodeRadius(degree: number): number {
  return Math.min(MAX_RADIUS, MIN_RADIUS + 2.5 * Math.sqrt(degree) * 1.4);
}

/**
 * How a set of focused Terms (the open Term, or search matches) lights up the graph.
 * An edge lights up when it touches a focused Term; the Term at its other end is "near".
 */
export function emphasis(
  focus: ReadonlySet<string>,
  edges: readonly { source: string; target: string }[],
): { near: Set<string>; edges: Set<string> } {
  const near = new Set<string>();
  const lit = new Set<string>();
  for (const { source, target } of edges) {
    if (!focus.has(source) && !focus.has(target)) continue;
    lit.add(edgeId(source, target));
    if (!focus.has(source)) near.add(source);
    if (!focus.has(target)) near.add(target);
  }
  return { near, edges: lit };
}

/** Stable id of an undirected edge, `source--target`; also the `data-edge` attribute in the DOM. */
export function edgeId(source: string, target: string): string {
  return `${source}--${target}`;
}
