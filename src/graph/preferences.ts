// The reader's saved choices, per browser: sounds muted, nodes coloured by Section, and the colour theme.
// Storage can be blocked (private modes, strict settings); then the choices live in memory for the visit.

import { browserStorage, safeStorage, type StorageLike } from "../site/storage.ts";

export const MUTE_STORAGE_KEY = "dld-muted";
export const COLOUR_STORAGE_KEY = "dld-colour-by-section";
/** Set once the ← → hint has been shown, so it never comes back. */
export const HINT_STORAGE_KEY = "dld-hint-seen";
/** Also read by `public/theme.js` before first paint: keep the key and the values in step. */
export const THEME_STORAGE_KEY = "dld-theme";

/** `color` is the default: white on deep purple. */
export type Theme = "color" | "light" | "dark";
export const THEMES: readonly Theme[] = ["color", "light", "dark"];
export const DEFAULT_THEME: Theme = "color";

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

export function createPreferences(storage: StorageLike | null): PreferenceStore {
  const store = safeStorage(storage);
  const read = (key: string) => store.get(key) === "1";
  const write = (key: string, value: boolean) => store.set(key, value ? "1" : "0");
  const readTheme = (): Theme => {
    const value = store.get(THEME_STORAGE_KEY);
    // Anything else, including the retired "system" choice, becomes the default.
    return THEMES.find((theme) => theme === value) ?? DEFAULT_THEME;
  };
  let current: Preferences = {
    muted: read(MUTE_STORAGE_KEY),
    colourBySection: read(COLOUR_STORAGE_KEY),
    theme: readTheme(),
    arrowHintSeen: read(HINT_STORAGE_KEY),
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
      write(MUTE_STORAGE_KEY, muted);
      change({ muted });
    },
    setColourBySection(on) {
      write(COLOUR_STORAGE_KEY, on);
      change({ colourBySection: on });
    },
    setTheme(theme) {
      store.set(THEME_STORAGE_KEY, theme);
      change({ theme });
    },
    markArrowHintSeen() {
      if (current.arrowHintSeen) return;
      write(HINT_STORAGE_KEY, true);
      change({ arrowHintSeen: true });
    },
  };
}

let page: PreferenceStore | undefined;

/** The page's preferences, backed by `localStorage`. Created on first use, in the browser. */
export function pagePreferences(): PreferenceStore {
  return (page ??= createPreferences(browserStorage()));
}
