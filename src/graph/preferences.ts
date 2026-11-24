// The reader's two saved choices, per browser: sounds muted, and nodes coloured by Section.
// Storage can be blocked (private modes, strict settings); then the choices live in memory for the visit.

export const MUTE_STORAGE_KEY = "dld-muted";
export const COLOUR_STORAGE_KEY = "dld-colour-by-section";

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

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

function read(storage: StorageLike | null, key: string): boolean {
  try {
    return storage?.getItem(key) === "1";
  } catch {
    return false;
  }
}

function write(storage: StorageLike | null, key: string, value: boolean) {
  try {
    storage?.setItem(key, value ? "1" : "0");
  } catch {
    // Blocked or full: the choice still applies until the page closes.
  }
}

export function createPreferences(storage: StorageLike | null): PreferenceStore {
  let current: Preferences = { muted: read(storage, MUTE_STORAGE_KEY), colourBySection: read(storage, COLOUR_STORAGE_KEY) };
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
      write(storage, MUTE_STORAGE_KEY, muted);
      change({ muted });
    },
    setColourBySection(on) {
      write(storage, COLOUR_STORAGE_KEY, on);
      change({ colourBySection: on });
    },
  };
}

function browserStorage(): StorageLike | null {
  try {
    return localStorage; // even reading the property can throw when storage is blocked
  } catch {
    return null;
  }
}

let page: PreferenceStore | undefined;

/** The page's preferences, backed by `localStorage`. Created on first use, in the browser. */
export function pagePreferences(): PreferenceStore {
  return (page ??= createPreferences(browserStorage()));
}
