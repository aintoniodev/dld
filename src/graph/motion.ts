// Frame-rate independent motion for the graph scene: colours and glow converge with an exponential
// time constant, while scale and the ring use an exact critically damped spring (ratio 1, no oscillation).

/** Time constant of the hover colour and glow transitions, in seconds. */
export const HOVER_TAU = 0.13;
/** Natural frequency of the critically damped scale spring, in radians per second. 2% settled in ~264 ms. */
export const SCALE_OMEGA = 22;
/** Natural frequency of the camera target spring, in radians per second. */
export const CAMERA_OMEGA = 9;
/** Natural frequency of the zoom and panel-offset springs, in radians per second. */
export const ZOOM_OMEGA = 11;
/** Time constant of the coast after the reader lets go of a drag, in seconds. */
export const COAST_TAU = 0.28;
/** Time constant of the one-shot hover pulse, in seconds. */
export const PULSE_TAU = 0.09;

/** Exponential decay toward `target` after `dt` seconds, independent of how many frames fit in `dt`. */
export function damp(current: number, target: number, tau: number, dt: number): number {
  if (dt <= 0 || tau <= 0) return current;
  return target + (current - target) * Math.exp(-dt / tau);
}

export interface Spring {
  value: number;
  velocity: number;
}

/**
 * One step of an exact critically damped spring (damping ratio 1) toward `target`, over `dt` seconds.
 * It never overshoots when approached from rest and is stable at any frame rate because it solves the
 * closed form rather than integrating per frame.
 */
export function stepCriticallyDampedSpring(state: Spring, target: number, omega: number, dt: number): Spring {
  if (dt <= 0) return state;
  if (omega <= 0) return { value: target, velocity: 0 };
  const offset = state.value - target;
  const decay = Math.exp(-omega * dt);
  const slope = (state.velocity + omega * offset) * dt;
  const value = target + (offset + slope) * decay;
  const velocity = (state.velocity - omega * slope) * decay;
  // A retarget while moving can carry enough momentum to cross the target. A spring that must not
  // overshoot stops on it rather than showing the crossing.
  if (offset !== 0 && (value - target) * offset < 0) return { value: target, velocity: 0 };
  return { value, velocity };
}

/** Whether a spring is close enough to its target to stop drawing frames. */
export function isSpringSettled(state: Spring, target: number, tolerance = 0.001): boolean {
  return Math.abs(state.value - target) <= tolerance && Math.abs(state.velocity) <= tolerance * 10;
}
