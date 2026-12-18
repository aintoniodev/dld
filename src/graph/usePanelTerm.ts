import { useEffect, useState } from "react";
import type { PanelTerm } from "./types.ts";

// A Term's panel JSON is fetched when the Term is opened and then cached for the visit: paging back and
// forth, and the carousel's neighbouring slides, never fetch the same Term twice.
const cache = new Map<string, PanelTerm>();
const inflight = new Map<string, Promise<PanelTerm | undefined>>();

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

/** The Term being shown, once its JSON has arrived; undefined while loading or on failure. */
export function usePanelTerm(termBase: string | undefined, slug: string | undefined): PanelTerm | undefined {
  const [term, setTerm] = useState<PanelTerm | undefined>(undefined);
  useEffect(() => {
    if (!termBase || !slug) return;
    let current = true;
    void fetchPanelTerm(termBase, slug).then((loaded) => {
      if (current) setTerm(loaded);
    });
    return () => {
      current = false;
    };
  }, [termBase, slug]);
  return term;
}
