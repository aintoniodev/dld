import { describe, expect, it } from "vitest";
import { damp, isSpringSettled, SCALE_OMEGA, stepCriticallyDampedSpring, type Spring } from "../src/graph/motion.ts";

/** Runs a step function at a fixed frame rate for `seconds` of simulated time. */
function run(fps: number, seconds: number, step: (dt: number) => void) {
  const frames = Math.round(fps * seconds);
  for (let frame = 0; frame < frames; frame++) step(1 / fps);
}

describe("frame-rate independent damping", () => {
  it("reaches the same value after one second at 30, 60 and 144 fps", () => {
    const values = [30, 60, 144].map((fps) => {
      let value = 0;
      run(fps, 1, (dt) => (value = damp(value, 1, 0.13, dt)));
      return value;
    });
    expect(values[1]).toBeCloseTo(values[0]!, 6);
    expect(values[2]).toBeCloseTo(values[0]!, 6);
    expect(values[0]).toBeGreaterThan(0.99);
  });

  it("has visibly started within 100 ms and is almost settled by 300 ms", () => {
    let value = 0;
    run(60, 0.1, (dt) => (value = damp(value, 1, 0.13, dt)));
    expect(value).toBeGreaterThan(0.5);
    run(60, 0.2, (dt) => (value = damp(value, 1, 0.13, dt)));
    expect(value).toBeGreaterThan(0.88);
  });
});

describe("critically damped spring", () => {
  it("never overshoots the target from rest", () => {
    let state: Spring = { value: 1, velocity: 0 };
    for (let frame = 0; frame < 120; frame++) {
      state = stepCriticallyDampedSpring(state, 1.22, SCALE_OMEGA, 1 / 60);
      expect(state.value).toBeLessThanOrEqual(1.22 + 1e-9);
      expect(state.value).toBeGreaterThanOrEqual(1);
    }
    expect(state.value).toBeCloseTo(1.22, 3);
  });

  it("moves visibly by 100 ms and settles within 2% in under 300 ms", () => {
    let state: Spring = { value: 1, velocity: 0 };
    run(60, 0.1, (dt) => (state = stepCriticallyDampedSpring(state, 1.2, SCALE_OMEGA, dt)));
    expect(state.value).toBeGreaterThan(1.08);

    let settledAt = Infinity;
    state = { value: 1, velocity: 0 };
    for (let ms = 0; ms <= 400; ms++) {
      state = stepCriticallyDampedSpring(state, 1.2, SCALE_OMEGA, 1 / 1000);
      if (settledAt === Infinity && Math.abs(state.value - 1.2) <= 0.004) settledAt = ms + 1;
    }
    expect(settledAt).toBeLessThanOrEqual(300);
    expect(isSpringSettled(state, 1.2)).toBe(true);
  });

  it("is stable at 30, 60 and 144 fps and agrees by 300 ms", () => {
    const values = [30, 60, 144].map((fps) => {
      let state: Spring = { value: 1, velocity: 0 };
      run(fps, 0.3, (dt) => (state = stepCriticallyDampedSpring(state, 1.2, SCALE_OMEGA, dt)));
      return state.value;
    });
    for (const value of values) expect(value).toBeCloseTo(1.2, 1);
    expect(values[2]).toBeCloseTo(values[0]!, 1);
  });
});
