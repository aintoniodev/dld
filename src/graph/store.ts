// The explorer's shared state and the public hooks other features (search, share, ...) build on.
// It is a module-level singleton, so every script on the page that imports it sees the same Term.
import { readTermParam, withTermParam } from "../site/url-state.ts";

export interface ExplorerState {
  /** Slug of the Term open in the panel, or null for the plain graph. */
  readonly selected: string | null;
  /** Terms to light up in the graph (e.g. search matches); null means no filter. */
  readonly highlight: ReadonlySet<string> | null;
}

type Listener = () => void;

let known: ReadonlySet<string> = new Set();
let started = false;
/** A Term the reader picked (e.g. a search result) before `startExplorer` had the Term list: opened as soon as it does. */
let pending: string | null = null;
let state: ExplorerState = { selected: null, highlight: null };
const listeners = new Set<Listener>();

function update(patch: Partial<ExplorerState>) {
  state = { ...state, ...patch };
  for (const listener of listeners) listener();
}

function pushUrl(slug: string | null) {
  history.pushState(null, "", `${location.pathname}${withTermParam(location.search, slug)}${location.hash}`);
}

/** The current state. Stable between changes, so it works with `useSyncExternalStore`. */
export function getExplorerState(): ExplorerState {
  return state;
}

/** Calls `listener` after every state change; returns the unsubscribe function. */
export function subscribeToExplorer(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Tells the store which Term slugs exist and applies `?term=` from the current URL. Call once, on load. */
export function startExplorer(slugs: readonly string[]) {
  known = new Set(slugs);
  started = true;
  syncFromUrl();
  addEventListener("popstate", syncFromUrl);
  const early = pending;
  pending = null;
  if (early) openTerm(early);
}

/**
 * Opens the panel on `slug` and puts it in the URL (`?term=slug`). Unknown slugs are ignored. Before the explorer
 * has started nothing is known yet, so the pick waits for `startExplorer` instead of being lost.
 */
export function openTerm(slug: string) {
  if (!started) {
    pending = slug;
    return;
  }
  if (!known.has(slug) || slug === state.selected) return;
  pushUrl(slug);
  update({ selected: slug });
}

/** Closes the panel, back to the full graph, and removes `term` from the URL. */
export function closeTerm() {
  pending = null;
  if (state.selected === null) return;
  pushUrl(null);
  update({ selected: null });
}

/** Lights up `slugs` in the graph and dims the rest; null clears it. */
export function setHighlight(slugs: Iterable<string> | null) {
  update({ highlight: slugs === null ? null : new Set(slugs) });
}

function syncFromUrl() {
  update({ selected: readTermParam(location.search, known) });
}
