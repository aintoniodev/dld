import { describe, expect, it } from "vitest";
import {
  BUBBLE_RADIUS_PX,
  cameraPosition,
  clampZoomDistance,
  doubleTapDistance,
  focusDistance,
  framedDistance,
  homePose,
  LABEL_MIN_DIAMETER_PX,
  pickNearestNode,
  pickNode,
  pinchDistance,
  project,
  projectedDiameter,
  type Pose,
} from "../src/graph/camera3d.ts";

const viewport = { width: 1000, height: 600 };
// Looking down -Z at the origin from 100 units away (azimuth 0, polar 90 degrees).
const front: Pose = { azimuth: 0, polar: Math.PI / 2, distance: 100, target: [0, 0, 0] };

describe("projection", () => {
  it("puts the point the camera looks at in the middle of the screen", () => {
    const screen = project([0, 0, 0], front, viewport);
    expect(screen?.x).toBeCloseTo(500, 5);
    expect(screen?.y).toBeCloseTo(300, 5);
    expect(screen?.depth).toBeCloseTo(100, 5);
  });

  it("puts a point on the world's right to the right of the middle, and one above it higher up the screen", () => {
    // From +Z looking at the origin, +X is to the right and +Y is up.
    expect(project([10, 0, 0], front, viewport)!.x).toBeGreaterThan(500);
    expect(project([0, 10, 0], front, viewport)!.y).toBeLessThan(300);
  });

  it("makes a nearer point (same offset) land further from the middle", () => {
    const near = project([10, 0, 50], front, viewport)!;
    const far = project([10, 0, -50], front, viewport)!;
    expect(near.x - 500).toBeGreaterThan(far.x - 500);
  });

  it("does not project a point behind the camera", () => {
    expect(project([0, 0, 200], front, viewport)).toBeUndefined();
  });

  it("orbits: turning the azimuth by 90 degrees puts the camera on the X axis", () => {
    const side = cameraPosition({ ...front, azimuth: Math.PI / 2 });
    expect(side[0]).toBeCloseTo(100, 5);
    expect(side[2]).toBeCloseTo(0, 5);
  });
});

describe("home view", () => {
  it("fits a sphere of the layout's extent inside both a wide and a narrow viewport", () => {
    for (const size of [viewport, { width: 400, height: 800 }]) {
      const pose = homePose(120, size);
      for (const point of [[120, 0, 0], [-120, 0, 0], [0, 120, 0], [0, -120, 0]] as const) {
        const screen = project(point, pose, size)!;
        expect(screen.x).toBeGreaterThanOrEqual(0);
        expect(screen.x).toBeLessThanOrEqual(size.width);
        expect(screen.y).toBeGreaterThanOrEqual(0);
        expect(screen.y).toBeLessThanOrEqual(size.height);
      }
    }
  });

  it("is the same every time", () => {
    expect(homePose(120, viewport)).toEqual(homePose(120, viewport));
  });
});

describe("picking", () => {
  const nodes = [
    { slug: "back", position: [0, 0, -40] as const, radius: 8 },
    { slug: "front", position: [0, 0, 40] as const, radius: 8 },
    { slug: "right", position: [30, 0, 0] as const, radius: 4 },
  ];

  it("picks the node under the pointer", () => {
    const at = project([30, 0, 0], front, viewport)!;
    expect(pickNode(nodes, front, viewport, at.x, at.y)).toBe("right");
  });

  it("picks the nearest of nodes that overlap on screen", () => {
    expect(pickNode(nodes, front, viewport, 500, 300)).toBe("front");
  });

  it("picks nothing in empty space", () => {
    expect(pickNode(nodes, front, viewport, 20, 20)).toBeNull();
  });

  it("still hits a small, far node within a finger's reach", () => {
    const tiny = [{ slug: "tiny", position: [0, 0, 0] as const, radius: 0.2 }];
    expect(pickNode(tiny, front, viewport, 506, 300)).toBe("tiny");
  });
});

describe("bubble cursor (tap picking)", () => {
  // Two overlapping nodes: "near" sits in front of the camera (z=40) but its centre is further from
  // the finger; "far" is behind it (z=-40) with its edge closer to the finger.
  const nearCentre = project([-1.9, 0, 40], front, viewport)!; // ≈ (480, 300)
  const farCentre = project([4.4, 0, -40], front, viewport)!; // ≈ (520, 300)
  const nodes = [
    { slug: "near", position: [-1.9, 0, 40] as const, radius: 2 },
    { slug: "far", position: [4.4, 0, -40] as const, radius: 2 },
  ];

  it("picks the node nearest the finger, not the one nearest the camera", () => {
    expect(nearCentre.x).toBeCloseTo(480, 0);
    expect(farCentre.x).toBeCloseTo(520, 0);
    // The finger is at 515: 5px from far's centre, 35px from near's. Depth says "near"; the bubble says "far".
    expect(pickNearestNode(nodes, front, viewport, 515, 300)).toBe("far");
  });

  it("measures to the node's projected edge, not its centre", () => {
    // One node centred at the origin, radius 8 (≈51px on screen): a finger 70px from the centre is
    // 19px from its edge (inside the capture radius) but 70px from the centre (well outside it).
    const big = [{ slug: "big", position: [0, 0, 0] as const, radius: 8 }];
    expect(pickNearestNode(big, front, viewport, 570, 300)).toBe("big");
  });

  it("breaks an edge tie (finger inside two discs) by centre distance, then by depth", () => {
    // Both discs contain the finger at (500, 300) (gap 0). "front" is nearer the camera but its
    // centre is 6px away; "back"'s centre is under the finger. List order puts "front" first.
    const tied = [
      { slug: "front", position: [0.56, 0, 40] as const, radius: 3 }, // centre ≈ (506, 300), depth 60
      { slug: "back", position: [0, 0, -40] as const, radius: 8 }, // centre (500, 300), depth 140
    ];
    expect(pickNearestNode(tied, front, viewport, 500, 300)).toBe("back");
    // Same centre distance for both: the nearer to the camera wins.
    const sameCentre = [
      { slug: "back", position: [0, 0, -40] as const, radius: 8 },
      { slug: "front", position: [0, 0, 40] as const, radius: 3 },
    ];
    expect(pickNearestNode(sameCentre, front, viewport, 500, 300)).toBe("front");
  });

  it("ignores nodes inside the near plane or projected off-screen", () => {
    // Depth 0.5 < near plane 1: an inflated radius that would otherwise swallow the tap.
    const tooClose = [{ slug: "clipped", position: [0, 0, 99.5] as const, radius: 8 }];
    expect(pickNearestNode(tooClose, front, viewport, 500, 300)).toBeNull();
    // Centre far off-screen to the right, disc reaching back into the viewport.
    const offscreen = [{ slug: "away", position: [300, 0, 0] as const, radius: 230 }];
    expect(pickNearestNode(offscreen, front, viewport, 990, 300)).toBeNull();
  });

  it("captures nothing beyond the 22px capture radius from every edge", () => {
    expect(BUBBLE_RADIUS_PX).toBe(22);
    expect(pickNearestNode(nodes, front, viewport, 650, 300)).toBeNull();
    // 23px past far's edge (520 + ≈9px radius + 23 ≈ 552) is outside; 21px past it is inside.
    expect(pickNearestNode(nodes, front, viewport, 552, 300)).toBeNull();
    expect(pickNearestNode(nodes, front, viewport, 550, 300)).toBe("far");
  });
});

describe("semantic zoom", () => {
  const home = 400;

  it("clamps every gesture to one range: a quarter of the framed distance (4x in) to 1.6x it (out)", () => {
    expect(clampZoomDistance(500, home)).toBe(500); // inside the range: untouched
    expect(clampZoomDistance(5000, home)).toBe(640);
    expect(clampZoomDistance(50, home)).toBe(100);
    expect(clampZoomDistance(200, home)).toBe(200);
    expect(clampZoomDistance(Number.NaN, home)).toBe(home);
  });

  it("a pinch that doubles the finger separation halves the distance, clamped at 4x", () => {
    expect(pinchDistance(home, 2, home)).toBe(200);
    expect(pinchDistance(home, 8, home)).toBe(100);
    expect(pinchDistance(200, 0.5, home)).toBe(400);
    expect(pinchDistance(200, 0.1, home)).toBe(640); // pinching far out stops at the same 1.6x limit as the wheel
  });

  it("guards the pinch against degenerate factors (zero separation, NaN, Infinity)", () => {
    for (const factor of [0, -1, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      expect(pinchDistance(200, factor, home)).toBe(200);
    }
    expect(pinchDistance(200, 1, home)).toBe(200);
  });

  it("double-tap toggles between the framed view and the closest zoom", () => {
    expect(doubleTapDistance(home, home)).toBe(home / 4);
    expect(doubleTapDistance(home / 4, home)).toBe(home);
    expect(doubleTapDistance(home / 3, home)).toBe(home);
  });

  it("a label appears once its node spans at least 28px", () => {
    const scale = project([0, 0, 0], front, viewport)!.scale;
    expect(LABEL_MIN_DIAMETER_PX).toBe(28);
    expect(projectedDiameter(28 / scale / 2, scale)).toBeCloseTo(28, 5);
    expect(projectedDiameter(1, scale)).toBeLessThan(LABEL_MIN_DIAMETER_PX);
    expect(projectedDiameter(10, scale)).toBeGreaterThan(LABEL_MIN_DIAMETER_PX);
  });
});

describe("an open Term beside its panel", () => {
  const wide = { width: 1440, height: 850 };

  it("lands in the middle of what the panel leaves uncovered", () => {
    const pose = homePose(100, wide);
    expect(project(pose.target, pose, { ...wide, coveredRight: 480 })!.x).toBeCloseTo(480);
  });

  it("comes closer for near neighbours, but never too close or farther than the whole graph", () => {
    const home = framedDistance(100, wide);
    expect(focusDistance(60, wide, home)).toBeLessThan(home);
    expect(focusDistance(60, { ...wide, coveredRight: 900 }, home)).toBeGreaterThan(focusDistance(60, wide, home));
    expect(focusDistance(0, wide, home)).toBeCloseTo(home * 0.4);
    expect(focusDistance(500, wide, home)).toBe(home);
  });
});
