import { useEffect, useState } from "react";
import type { PanelTerm } from "./types.ts";

// A Term's panel JSON is fetched when the Term is opened and then cached for the visit: paging back and
// forth, and the carousel's neighbouring slides, never fetch the same Term twice.
const cache = new Map<string, PanelTerm>();
const inflight = new Map<string, Promise<PanelTerm | undefined>>();

const keyOf = (termBase: string | undefined, slug: string | undefined) => (termBase && slug ? `${termBase}${slug}` : "");

/** The cached fetch for one Term's panel JSON from `termBase`, or undefined when it cannot be loaded. */
export function fetchPanelTerm(termBase: string, slug: string): Promise<PanelTerm | undefined> {
  const key = `${termBase}${slug}`;
  const cached = cache.get(key);
  if (cached) return Promise.resolve(cached);
  const pending = inflight.get(key);
  if (pending) return pending;
  const request = (async () => {
    try {
      const response = await fetch(`${key}.json`);
      if (!response.ok) return undefined;
      const term = (await response.json()) as PanelTerm;
      cache.set(key, term);
      return term;
    } catch {
      return undefined;
    } finally {
      inflight.delete(key);
    }
  })();
  inflight.set(key, request);
  return request;
}

interface PanelTermState {
  /** The exact `termBase + slug` this state belongs to; anything else is stale and never rendered. */
  key: string;
  term?: PanelTerm;
  /** The fetch for `key` finished without a Term. */
  error: boolean;
}

export interface PanelTermView {
  /** The Term, only when it belongs to the requested slug — never the previous Term's content. */
  term?: PanelTerm;
  loading: boolean;
  error: boolean;
}

/**
 * The Term being shown, keyed to the request: when `slug` changes, the previous Term is dropped at once
 * (its content would otherwise sit under the new bar while the fetch runs, and Share/Copy could act on
 * the wrong Term). A cached Term is seeded synchronously, so revisiting it never flashes an empty panel.
 */
export function usePanelTerm(termBase: string | undefined, slug: string | undefined): PanelTermView {
  const key = keyOf(termBase, slug);
  const [state, setState] = useState<PanelTermState>(() => ({ key, term: cache.get(key), error: false }));

  useEffect(() => {
    if (!key) return;
    const cached = cache.get(key);
    if (cached) {
      setState({ key, term: cached, error: false });
      return;
    }
    let current = true;
    void fetchPanelTerm(termBase!, slug!).then((loaded) => {
      if (current) setState(loaded ? { key, term: loaded, error: false } : { key, error: true });
    });
    return () => {
      current = false;
    };
  }, [key, slug]);

  // A cached Term is shown in the very render the slug changes, not one effect later.
  const cached = state.key === key ? undefined : cache.get(key);
  const own = state.key === key ? state : cached ? { key, term: cached, error: false } : undefined;
  return {
    term: own?.term,
    loading: key !== "" && (own === undefined || (own.term === undefined && !own.error)),
    error: own?.error ?? false,
  };
}
