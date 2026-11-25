// The reader's two saved choices, per browser: sounds muted, and nodes coloured by Section.
// Storage can be blocked (private modes, strict settings); then the choices live in memory for the visit.

import { browserStorage, safeStorage, type StorageLike } from "../site/storage.ts";

export const MUTE_STORAGE_KEY = "dld-muted";
export const COLOUR_STORAGE_KEY = "dld-colour-by-section";

export type { StorageLike };

export interface Preferences {
  readonly muted: boolean;
  readonly colourBySection: boolean;
}

export interface PreferenceStore {
  /** The current choices. Stable between changes, so it works with `useSyncExternalStore`. */
  get(): Preferences;
  subscribe(listener: () => void): () => void;
  setMuted(muted: boolean): void;
  setColourBySection(on: boolean): void;
}

export function createPreferences(storage: StorageLike | null): PreferenceStore {
  const store = safeStorage(storage);
  const read = (key: string) => store.get(key) === "1";
  const write = (key: string, value: boolean) => store.set(key, value ? "1" : "0");
  let current: Preferences = { muted: read(MUTE_STORAGE_KEY), colourBySection: read(COLOUR_STORAGE_KEY) };
  const listeners = new Set<() => void>();

  const change = (patch: Partial<Preferences>) => {
    current = { ...current, ...patch };
    for (const listener of listeners) listener();
  };

  return {
    get: () => current,
    subscribe(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    setMuted(muted) {
      write(MUTE_STORAGE_KEY, muted);
      change({ muted });
    },
    setColourBySection(on) {
      write(COLOUR_STORAGE_KEY, on);
      change({ colourBySection: on });
    },
  };
}

let page: PreferenceStore | undefined;

/** The page's preferences, backed by `localStorage`. Created on first use, in the browser. */
export function pagePreferences(): PreferenceStore {
  return (page ??= createPreferences(browserStorage()));
}
