// The reader's saved choices, per browser: sounds muted, nodes coloured by Section, and the colour theme.
// Storage can be blocked (private modes, strict settings); then the choices live in memory for the visit.

export const MUTE_STORAGE_KEY = "dld-muted";
export const COLOUR_STORAGE_KEY = "dld-colour-by-section";
/** Set once the ← → hint has been shown, so it never comes back. */
export const HINT_STORAGE_KEY = "dld-hint-seen";
/** Also read by `public/theme.js` before first paint: keep the key and the values in step. */
export const THEME_STORAGE_KEY = "dld-theme";

/** `system` follows the device's light or dark setting; the others override it. */
export type Theme = "system" | "light" | "dark";
export const THEMES: readonly Theme[] = ["system", "light", "dark"];

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface Preferences {
  readonly muted: boolean;
  readonly colourBySection: boolean;
  readonly theme: Theme;
  /** The one-time hint that ← → browse Terms has been shown. */
  readonly arrowHintSeen: boolean;
}

export interface PreferenceStore {
  /** The current choices. Stable between changes, so it works with `useSyncExternalStore`. */
  get(): Preferences;
  subscribe(listener: () => void): () => void;
  setMuted(muted: boolean): void;
  setColourBySection(on: boolean): void;
  setTheme(theme: Theme): void;
  markArrowHintSeen(): void;
}

function read(storage: StorageLike | null, key: string): boolean {
  try {
    return storage?.getItem(key) === "1";
  } catch {
    return false;
  }
}

function readTheme(storage: StorageLike | null): Theme {
  try {
    const value = storage?.getItem(THEME_STORAGE_KEY);
    return THEMES.find((theme) => theme === value) ?? "system";
  } catch {
    return "system";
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
  let current: Preferences = {
    muted: read(storage, MUTE_STORAGE_KEY),
    colourBySection: read(storage, COLOUR_STORAGE_KEY),
    theme: readTheme(storage),
    arrowHintSeen: read(storage, HINT_STORAGE_KEY),
  };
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
    setTheme(theme) {
      try {
        storage?.setItem(THEME_STORAGE_KEY, theme);
      } catch {
        // Blocked or full: the choice still applies until the page closes.
      }
      change({ theme });
    },
    markArrowHintSeen() {
      if (current.arrowHintSeen) return;
      write(storage, HINT_STORAGE_KEY, true);
      change({ arrowHintSeen: true });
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
