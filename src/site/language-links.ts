// The language toggle is a plain link. These helpers keep the reader's state (open Term, search) in it,
// so switching language keeps both. Client-side only.

/** Query parameters that follow the reader from one language to the other. */
const CARRIED = ["term", "q"] as const;

/** `href` with the carried parameters of `search` (the current query string) applied; its other parameters are kept. */
export function carryParams(href: string, search: string, origin = "http://localhost"): string {
  const url = new URL(href, origin);
  for (const key of CARRIED) url.searchParams.delete(key);
  // In the order they have in the current URL, so the link's query reads like the page's.
  for (const [key, value] of new URLSearchParams(search)) {
    if ((CARRIED as readonly string[]).includes(key)) url.searchParams.set(key, value);
  }
  return url.pathname + url.search + url.hash;
}

/** Points every language link at the other language's page with the current `term` and `q`. Call after the URL changes. */
export function syncLanguageLinks() {
  for (const link of document.querySelectorAll<HTMLAnchorElement>("a[data-language]")) {
    const base = (link.dataset["baseHref"] ??= link.getAttribute("href") ?? "");
    link.setAttribute("href", carryParams(base, location.search, location.href));
  }
}
