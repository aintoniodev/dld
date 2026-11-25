// Client-safe: no yaml, no filesystem. Browser scripts import from here, never from index.ts.
export const LANGS = ["es", "en"] as const;
export type Lang = (typeof LANGS)[number];
