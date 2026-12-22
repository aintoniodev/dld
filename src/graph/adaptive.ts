// Adaptive loading (Osmani, web.dev 2019): a reader on a constrained device or connection gets the cheap
// rendering — no MSAA, no upscaled pixel ratio, no idle auto-rotate — while everyone else keeps the full one.

export interface AdaptiveInput {
  /** `navigator.deviceMemory` in GiB, when the browser reports it (Chromium only). */
  deviceMemory?: number;
  /** `navigator.connection.saveData`, when reported. */
  saveData?: boolean;
  reducedMotion: boolean;
  devicePixelRatio: number;
}

export interface AdaptiveSettings {
  /** True when rendering should be cut down for a constrained device/connection. */
  lowPower: boolean;
  pixelRatio: number;
  antialias: boolean;
  autoRotate: boolean;
}

/**
 * The cheap settings when memory is at most ~4 GiB or Save-Data is on. Reduced motion only stops the idle turn: it is
 * a preference about movement, not a sign of a slow device, so the picture stays as sharp as for anyone else.
 */
export function adaptiveSettings(input: AdaptiveInput): AdaptiveSettings {
  const lowPower = (input.deviceMemory !== undefined && input.deviceMemory <= 4) || input.saveData === true;
  if (lowPower) return { lowPower: true, pixelRatio: 1, antialias: false, autoRotate: false };
  return { lowPower: false, pixelRatio: Math.min(input.devicePixelRatio || 1, 2), antialias: true, autoRotate: !input.reducedMotion };
}

/**
 * Reads the current browser's signals. This is a snapshot taken when a scene is built: a later
 * change (e.g. toggling reduced motion in OS settings) does not re-tune the pixel ratio or MSAA
 * mid-session — only the idle auto-rotate follows it, via the scene's own media query.
 */
export function browserAdaptiveSettings(): AdaptiveSettings {
  const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  return adaptiveSettings({
    deviceMemory: nav.deviceMemory,
    saveData: nav.connection?.saveData,
    reducedMotion: matchMedia("(prefers-reduced-motion: reduce)").matches,
    devicePixelRatio: window.devicePixelRatio || 1,
  });
}

/** Runs `fn` when the browser is idle (or after a short timeout where idle callbacks are unavailable). */
export function whenIdle(fn: () => void, timeoutMs = 2000): () => void {
  if (typeof requestIdleCallback === "function") {
    const id = requestIdleCallback(fn, { timeout: timeoutMs });
    return () => cancelIdleCallback(id);
  }
  const id = setTimeout(fn, Math.min(timeoutMs, 1000));
  return () => clearTimeout(id);
}
