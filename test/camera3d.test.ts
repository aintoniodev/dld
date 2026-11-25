import { describe, expect, it } from "vitest";
import { cameraPosition, homePose, pickNode, project, type Pose } from "../src/graph/camera3d.ts";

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
