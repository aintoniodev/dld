// Adaptive loading (Osmani, web.dev 2019): a reader on a constrained device or connection is spared the graph's idle
// turn, the one thing here that keeps the GPU busy without them asking for it. The picture itself is never cut down: the
// signals are not reliable enough for that (Brave reports a made-up `deviceMemory`), and a jagged graph looks broken.

export interface AdaptiveInput {
  /** `navigator.deviceMemory` in GiB, when the browser reports it (Chromium only). */
  deviceMemory?: number;
  /** `navigator.connection.saveData`, when reported. */
  saveData?: boolean;
  reducedMotion: boolean;
}

export interface AdaptiveSettings {
  autoRotate: boolean;
}

/** The idle turn stops at ~4 GiB of memory or less, under Save-Data and under reduced motion. */
export function adaptiveSettings(input: AdaptiveInput): AdaptiveSettings {
  const constrained = (input.deviceMemory !== undefined && input.deviceMemory <= 4) || input.saveData === true;
  return { autoRotate: !constrained && !input.reducedMotion };
}

/** The screen's own pixel ratio, up to 2: beyond that the extra pixels cost more than they show. */
export function sharpPixelRatio(devicePixelRatio: number): number {
  return Math.min(devicePixelRatio || 1, 2);
}

/**
 * Reads the current browser's signals. This is a snapshot taken when a scene is built: afterwards the scene itself
 * follows reduced motion.
 */
export function browserAdaptiveSettings(): AdaptiveSettings {
  const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  return adaptiveSettings({
    deviceMemory: nav.deviceMemory,
    saveData: nav.connection?.saveData,
    reducedMotion: matchMedia("(prefers-reduced-motion: reduce)").matches,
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
