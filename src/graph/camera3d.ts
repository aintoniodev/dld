// The orbit camera as pure maths: where it sits, where a point lands on screen, which node a click hits.
// The renderer feeds these numbers to Three.js; the e2e test uses the same functions to find a node to click.
import type { Vec3 } from "./layout3d.ts";

/** An orbit camera: it circles `target` at `distance`, looking at it, with +Y up. Angles in radians. */
export interface Pose {
  /** Turn around the Y axis; 0 looks from +Z towards the target. */
  azimuth: number;
  /** Angle from straight up (+Y): 0 looks down from above, π/2 level, π from below. */
  polar: number;
  distance: number;
  target: Vec3;
}

export interface Viewport {
  width: number;
  height: number;
}

/** Vertical field of view in degrees. */
export const FOV = 50;

const tanHalfFov = Math.tan((FOV * Math.PI) / 360);
const MIN_POLAR = 0.05;
export const clampPolar = (polar: number) => Math.min(Math.PI - MIN_POLAR, Math.max(MIN_POLAR, polar));

export function cameraPosition(pose: Pose): Vec3 {
  const { azimuth, polar, distance, target } = pose;
  const flat = Math.sin(polar) * distance;
  return [target[0] + flat * Math.sin(azimuth), target[1] + Math.cos(polar) * distance, target[2] + flat * Math.cos(azimuth)];
}

const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const normalise = (v: Vec3): Vec3 => {
  const length = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / length, v[1] / length, v[2] / length];
};

function basis(pose: Pose) {
  const position = cameraPosition(pose);
  const forward = normalise([pose.target[0] - position[0], pose.target[1] - position[1], pose.target[2] - position[2]]);
  const right = normalise(cross(forward, [0, 1, 0]));
  return { position, forward, right, up: cross(right, forward) };
}

/** A point on screen (CSS pixels from the top-left) and its distance in front of the camera. Undefined if behind it. */
export function project(point: Vec3, pose: Pose, viewport: Viewport): { x: number; y: number; depth: number; scale: number } | undefined {
  const { position, forward, right, up } = basis(pose);
  const offset: Vec3 = [point[0] - position[0], point[1] - position[1], point[2] - position[2]];
  const depth = dot(offset, forward);
  if (depth <= 0.001) return undefined;
  // Pixels per scene unit at this depth.
  const scale = viewport.height / 2 / tanHalfFov / depth;
  return {
    x: viewport.width / 2 + dot(offset, right) * scale,
    y: viewport.height / 2 - dot(offset, up) * scale,
    depth,
    scale,
  };
}

/** Semantic zoom: the closest pinch/double-tap zoom, as a multiple of the framed distance (4x closer). */
export const MAX_ZOOM = 4;

/** Clamps a camera distance to the semantic-zoom range: the framed distance down to a quarter of it. */
export function clampZoomDistance(distance: number, home: number): number {
  return Math.min(home, Math.max(home / MAX_ZOOM, distance));
}

/** The distance after a pinch that stretched the fingers by `factor` (1 = no change) from `start`. */
export function pinchDistance(start: number, factor: number, home: number): number {
  if (factor <= 0) return clampZoomDistance(start, home);
  return clampZoomDistance(start / factor, home);
}

/** Double-tap toggles between the framed view and the closest zoom. */
export function doubleTapDistance(current: number, home: number): number {
  return current > home / 2 ? home / MAX_ZOOM : home;
}

/** A node's on-screen diameter in CSS pixels: twice its projected radius. */
export function projectedDiameter(radius: number, scale: number): number {
  return 2 * radius * scale;
}

/** Semantic zoom: a node's label is shown only once the node spans at least this many pixels. */
export const LABEL_MIN_DIAMETER_PX = 28;

/** How far back to put the camera so a sphere of `extent` around the target fits the viewport, with a margin. */
export function framedDistance(extent: number, viewport: Viewport): number {
  const tanHalfWidth = tanHalfFov * (viewport.width / viewport.height);
  const half = Math.atan(Math.min(tanHalfFov, tanHalfWidth));
  return (extent / Math.sin(half)) * 1.08;
}

/** The camera the home graph opens with: slightly above and to the side, whole graph in view. */
export function homePose(extent: number, viewport: Viewport): Pose {
  return { azimuth: 0.55, polar: 1.25, distance: framedDistance(extent, viewport), target: [0, 0, 0] };
}

const MIN_HIT_PX = 12;

/** The slug of the node under (`x`, `y`), the nearest to the camera if several overlap; null over empty space. */
export function pickNode(
  nodes: readonly { slug: string; position: Vec3; radius: number }[],
  pose: Pose,
  viewport: Viewport,
  x: number,
  y: number,
): string | null {
  let best: { slug: string; depth: number } | null = null;
  for (const node of nodes) {
    const screen = project(node.position, pose, viewport);
    if (!screen) continue;
    const reach = Math.max(node.radius * screen.scale, MIN_HIT_PX);
    if (Math.hypot(screen.x - x, screen.y - y) <= reach && (!best || screen.depth < best.depth)) best = { slug: node.slug, depth: screen.depth };
  }
  return best?.slug ?? null;
}

/** The bubble cursor's capture radius: half of a 44 px finger, in CSS pixels. */
export const BUBBLE_RADIUS_PX = 22;

/**
 * The slug of the node the bubble cursor at (`x`, `y`) captures, or null when none is close enough.
 *
 * Unlike `pickNode`, this is the Grossman–Balakrishnan bubble cursor: the target is the node whose
 * projected *edge* is nearest to the finger (centre distance minus the node's projected radius), and
 * depth is ignored, so the node nearest the finger wins even when another overlapping node is nearer
 * the camera. Measuring to the edge means a large node still counts when its centre is outside the
 * 22 px capture radius but its sphere reaches under the finger.
 */
export function pickNearestNode(
  nodes: readonly { slug: string; position: Vec3; radius: number }[],
  pose: Pose,
  viewport: Viewport,
  x: number,
  y: number,
  captureRadius = BUBBLE_RADIUS_PX,
): string | null {
  let best: { slug: string; gap: number } | null = null;
  for (const node of nodes) {
    const screen = project(node.position, pose, viewport);
    if (!screen) continue;
    const gap = Math.max(0, Math.hypot(screen.x - x, screen.y - y) - node.radius * screen.scale);
    if (gap > captureRadius) continue;
    if (!best || gap < best.gap) best = { slug: node.slug, gap };
  }
  return best?.slug ?? null;
}
