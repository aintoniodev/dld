// The one place that touches browser storage. Storage can be blocked (private modes, strict settings),
// so every read and write here fails silently: a read gives `null`, a write does nothing.

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface SafeStorage {
  /** The stored value, or `null` when there is none or storage is blocked or missing. */
  get(key: string): string | null;
  /** Stores the value; does nothing when storage is blocked, full or missing. */
  set(key: string, value: string): void;
}

export function browserStorage(): StorageLike | null {
  try {
    return localStorage; // even reading the property can throw when storage is blocked
  } catch {
    return null;
  }
}

/** Wraps `storage` (default: the browser's `localStorage`) so that it never throws. */
export function safeStorage(storage: StorageLike | null = browserStorage()): SafeStorage {
  return {
    get(key) {
      try {
        return storage?.getItem(key) ?? null;
      } catch {
        return null;
      }
    },
    set(key, value) {
      try {
        storage?.setItem(key, value);
      } catch {
        // Blocked or full: the caller carries on without persistence.
      }
    },
  };
}
