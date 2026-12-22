// The graph's 3D layout: a pure function from graph data to positions, radii and Section clusters.
// No DOM, no Three.js, no randomness: the same input always gives the same layout (and so does a
// different order of the same input), so tests and the e2e click target can rely on it.
// The same module serves the home graph and the small graph on a Term page (`neighbourhood`).
import type { GraphConnection, GraphNode } from "./types.ts";

export type Vec3 = readonly [number, number, number];

export interface LayoutNode {
  slug: string;
  section: string;
  /** Number of Connections. */
  degree: number;
  /** Sphere radius in scene units; grows with `degree`. */
  radius: number;
  position: Vec3;
}

/** The bounding sphere of one Section's Terms. */
export interface Cluster {
  section: string;
  centre: Vec3;
  radius: number;
}

export interface GraphLayout {
  /** Grouped by Section (in the order given), then most connected first. */
  nodes: LayoutNode[];
  /** Sorted, each Connection once. */
  connections: GraphConnection[];
  /** One per Section that has Terms, in Section order. */
  clusters: Cluster[];
  /** Radius of the sphere around the origin that holds every node. */
  extent: number;
}

type GraphShape = { nodes: readonly Pick<GraphNode, "slug" | "section" | "degree">[]; connections: readonly GraphConnection[] };

const MIN_RADIUS = 2.2;
const RADIUS_RANGE = 6.5;
const GAP = 5; // free space kept between two spheres
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

/** Node radius: `2.2 + log1p(n) / log1p(max) * 6.5`, so the most connected Term is 8.7 and an isolated one 2.2. */
export function nodeRadius(degree: number, maxDegree: number): number {
  if (maxDegree <= 0) return MIN_RADIUS;
  return MIN_RADIUS + (Math.log1p(degree) / Math.log1p(maxDegree)) * RADIUS_RANGE;
}

/** The `index`-th of `count` evenly spread directions on the unit sphere (a Fibonacci spiral). */
function direction(index: number, count: number): Vec3 {
  const y = 1 - (2 * (index + 0.5)) / count;
  const ring = Math.sqrt(Math.max(0, 1 - y * y));
  const angle = index * GOLDEN_ANGLE;
  return [Math.cos(angle) * ring, y, Math.sin(angle) * ring];
}

const scale = (v: Vec3, k: number): [number, number, number] => [v[0] * k, v[1] * k, v[2] * k];
const length = (v: Vec3) => Math.hypot(v[0], v[1], v[2]);
const add = (a: Vec3, b: Vec3): [number, number, number] => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a: Vec3, b: Vec3): [number, number, number] => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

/** Positions one Section's Terms around the origin: the most connected in the middle, none touching. */
function arrangeSection(members: readonly { radius: number }[]): [number, number, number][] {
  const count = members.length;
  if (count === 1) return [[0, 0, 0]];
  const widest = Math.max(...members.map((member) => member.radius));
  const reach = (2 * widest + GAP) * Math.cbrt(count) * 1.2;
  const positions = members.map((_, index) => scale(direction(index, count), reach * Math.cbrt((index + 0.5) / count)));
  // Push apart any pair that still touches. Fixed pass order, so the result is deterministic.
  for (let pass = 0; pass < 200; pass++) {
    let moved = false;
    for (let a = 0; a < count; a++) {
      for (let b = a + 1; b < count; b++) {
        const wanted = members[a]!.radius + members[b]!.radius + GAP;
        const offset = sub(positions[b]!, positions[a]!);
        const gap = length(offset);
        if (gap >= wanted) continue;
        const away = gap === 0 ? direction(a + b, count) : scale(offset, 1 / gap);
        const push = (wanted - gap) / 2 + 1e-6;
        positions[a] = sub(positions[a]!, scale(away, push));
        positions[b] = add(positions[b]!, scale(away, push));
        moved = true;
      }
    }
    if (!moved) break;
  }
  return positions;
}

/** Moves apart every pair of spheres closer than their radii plus `gap`. Returns whether any had to move. */
function separate(centres: [number, number, number][], radii: readonly number[], gap: number): boolean {
  let moved = false;
  for (let a = 0; a < centres.length; a++) {
    for (let b = a + 1; b < centres.length; b++) {
      const wanted = radii[a]! + radii[b]! + gap;
      const offset = sub(centres[b]!, centres[a]!);
      const apart = length(offset);
      if (apart >= wanted) continue;
      const away = apart === 0 ? direction(a + b, centres.length * 2) : scale(offset, 1 / apart);
      // The smaller sphere gives way to the bigger one.
      const share = radii[b]! / (radii[a]! + radii[b]!);
      const push = wanted - apart + 1e-6;
      centres[a] = sub(centres[a]!, scale(away, push * share));
      centres[b] = add(centres[b]!, scale(away, push * (1 - share)));
      moved = true;
    }
  }
  return moved;
}

/**
 * Packs the Section clusters into a ball around the origin. They start spread out in dictionary order, then are drawn
 * inwards while kept apart, so small Sections fill the space between the big ones. Deterministic: fixed passes, no chance.
 */
function packClusters(radii: readonly number[], gap: number): [number, number, number][] {
  if (radii.length <= 1) return radii.map(() => [0, 0, 0]);
  const total = radii.reduce((sum, radius) => sum + radius, 0);
  let centres = radii.map((_, index) => scale(direction(index, radii.length), total));
  for (let pass = 0; pass < 300; pass++) {
    centres = centres.map((centre) => scale(centre, 0.96));
    for (let settle = 0; settle < 8 && separate(centres, radii, gap); settle++);
  }
  for (let settle = 0; settle < 500 && separate(centres, radii, gap); settle++);
  // Whatever the passes left touching, a little uniform growth clears.
  let growth = 1;
  for (let a = 0; a < centres.length; a++) {
    for (let b = a + 1; b < centres.length; b++) {
      growth = Math.max(growth, (radii[a]! + radii[b]! + gap) / length(sub(centres[a]!, centres[b]!)));
    }
  }
  // Centre the ball on the origin, which is what the camera turns around: step towards the farthest cluster, less each time.
  let middle: Vec3 = [0, 0, 0];
  for (let step = 1; step <= 400; step++) {
    let farthest = 0;
    let reach = -1;
    centres.forEach((centre, index) => {
      const distance = length(sub(centre, middle)) + radii[index]!;
      if (distance > reach) [reach, farthest] = [distance, index];
    });
    middle = add(middle, scale(sub(centres[farthest]!, middle), 1 / (step + 1)));
  }
  return centres.map((centre) => scale(sub(centre, middle), growth));
}

/** Lays out `graph`: one cluster per Section, packed into a ball, the Section's Terms inside it. */
export function layoutGraph(nodes: GraphShape["nodes"], connections: GraphShape["connections"], sections: readonly string[]): GraphLayout {
  const maxDegree = nodes.reduce((max, node) => Math.max(max, node.degree), 0);
  const known = new Set(nodes.map((node) => node.slug));

  // Sections in the given order, then any others by slug.
  const present = [...new Set(nodes.map((node) => node.section))];
  const order = [...sections.filter((slug) => present.includes(slug)), ...present.filter((slug) => !sections.includes(slug)).sort()];

  const groups = order.map((section) => {
    const members = nodes
      .filter((node) => node.section === section)
      .map((node) => ({ ...node, radius: nodeRadius(node.degree, maxDegree) }))
      .sort((a, b) => b.degree - a.degree || (a.slug < b.slug ? -1 : 1));
    const local = arrangeSection(members);
    const radius = Math.max(...members.map((member, i) => length(local[i]!) + member.radius)) + GAP / 2;
    return { section, members, local, radius };
  });

  const centres = packClusters(groups.map((group) => group.radius), GAP * 2);

  const layoutNodes: LayoutNode[] = [];
  const clusters: Cluster[] = [];
  let extent = 0;
  groups.forEach((group, index) => {
    const centre = centres[index]!;
    clusters.push({ section: group.section, centre, radius: group.radius });
    group.members.forEach((member, i) => {
      layoutNodes.push({
        slug: member.slug,
        section: member.section,
        degree: member.degree,
        radius: member.radius,
        position: add(centre, group.local[i]!),
      });
      extent = Math.max(extent, length(add(centre, group.local[i]!)) + member.radius);
    });
  });

  const seen = new Set<string>();
  const layoutConnections = connections
    .filter(({ source, target }) => known.has(source) && known.has(target) && source !== target)
    .map(({ source, target }) => (source < target ? { source, target } : { source: target, target: source }))
    .filter(({ source, target }) => !seen.has(`${source}--${target}`) && !!seen.add(`${source}--${target}`))
    .sort((a, b) => (a.source === b.source ? (a.target < b.target ? -1 : 1) : a.source < b.source ? -1 : 1));

  return { nodes: layoutNodes, connections: layoutConnections, clusters, extent };
}

/** A Term and its direct Connections (one hop), with the Connections that join them to it. Empty for an unknown Term. */
export function neighbourhood<N extends Pick<GraphNode, "slug">>(
  graph: { nodes: readonly N[]; connections: readonly GraphConnection[] },
  slug: string,
): { nodes: N[]; connections: GraphConnection[] } {
  if (!graph.nodes.some((node) => node.slug === slug)) return { nodes: [], connections: [] };
  const touching = graph.connections.filter(({ source, target }) => source === slug || target === slug);
  const keep = new Set([slug, ...touching.flatMap(({ source, target }) => [source, target])]);
  return { nodes: graph.nodes.filter((node) => keep.has(node.slug)), connections: touching };
}
