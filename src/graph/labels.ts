// Where each Term's name goes on screen: pure geometry, no DOM. A name must be readable and plainly belong to one node.

export type LabelSide = "below" | "above" | "right" | "left";

export interface LabelItem {
  slug: string;
  /** The node's centre and radius on screen, in CSS pixels. */
  x: number;
  y: number;
  radius: number;
  /** The name's own size. */
  width: number;
  height: number;
  /** Show it even over other nodes when there is no clean spot (the open Term, its neighbours, the biggest Terms). */
  insist: boolean;
  /** The side it had in the last frame: tried first, so names don't hop about while the graph turns. */
  side?: LabelSide;
}

export interface PlacedLabel {
  left: number;
  top: number;
  side: LabelSide;
}

const SIDES: readonly LabelSide[] = ["below", "above", "right", "left"];
const OFFSET = 5; // px between a node and its name
const CLEARANCE = 4; // px kept between a name and anyone else's node, so it is plain whose it is

function spot({ x, y, radius, width, height }: LabelItem, side: LabelSide): { left: number; top: number } {
  if (side === "below") return { left: x - width / 2, top: y + radius + OFFSET };
  if (side === "above") return { left: x - width / 2, top: y - radius - OFFSET - height };
  return { left: side === "right" ? x + radius + OFFSET : x - radius - OFFSET - width, top: y - height / 2 };
}

/**
 * Places the names of `items`, given strongest first, inside `viewport`. Names never overlap each other, and stay off
 * other nodes (`discs`) unless they insist. The ones with no room are left out.
 */
export function placeLabels(
  items: readonly LabelItem[],
  discs: readonly { slug: string; x: number; y: number; radius: number }[],
  viewport: { width: number; height: number },
): Map<string, PlacedLabel> {
  const placed = new Map<string, PlacedLabel>();
  const boxes: { left: number; right: number; top: number; bottom: number }[] = [];
  for (const item of items) {
    const free = [...new Set([...(item.side ? [item.side] : []), ...SIDES])]
      .map((side) => ({ side, ...spot(item, side) }))
      .filter(({ left, top }) => {
        const right = left + item.width;
        const bottom = top + item.height;
        return (
          left >= 0 && right <= viewport.width && top >= 0 && bottom <= viewport.height &&
          !boxes.some((box) => left < box.right + 5 && right + 5 > box.left && top < box.bottom + 3 && bottom + 3 > box.top)
        );
      });
    const covers = ({ left, top }: { left: number; top: number }) =>
      discs.some((disc) => {
        if (disc.slug === item.slug) return false;
        const dx = disc.x - Math.min(left + item.width, Math.max(left, disc.x));
        const dy = disc.y - Math.min(top + item.height, Math.max(top, disc.y));
        return Math.hypot(dx, dy) < disc.radius + CLEARANCE;
      });
    const chosen = free.find((candidate) => !covers(candidate)) ?? (item.insist ? free[0] : undefined);
    if (!chosen) continue;
    placed.set(item.slug, chosen);
    boxes.push({ left: chosen.left, right: chosen.left + item.width, top: chosen.top, bottom: chosen.top + item.height });
  }
  return placed;
}

/** How many of the most connected Terms are named whatever is around them. */
export const ALWAYS_NAMED = 6;

/** The slugs of the most connected Terms. */
export function mostConnected(nodes: readonly { slug: string; degree: number }[], count = ALWAYS_NAMED): Set<string> {
  return new Set([...nodes].sort((a, b) => b.degree - a.degree || (a.slug < b.slug ? -1 : 1)).slice(0, count).map((node) => node.slug));
}
