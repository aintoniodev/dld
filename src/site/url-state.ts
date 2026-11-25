// The site's URL state: the query parameters `term` (the open Term) and `q` (the search text).
// The only place that knows their names. Pure, so the browser and the build can both use it.
// Each writer leaves the other parameters alone.

const TERM = "term";
const QUERY = "q";

/** Query parameters that follow the reader from one page or language to another. */
export const URL_STATE_PARAMS = [TERM, QUERY] as const;

function setParam(search: string, key: string, value: string | null): string {
  const params = new URLSearchParams(search);
  if (value === null) params.delete(key);
  else params.set(key, value);
  const text = params.toString();
  return text ? `?${text}` : "";
}

/** The open Term's slug, or null if the query string names none or names an unknown Term. */
export function readTermParam(search: string, known: ReadonlySet<string>): string | null {
  const slug = new URLSearchParams(search).get(TERM);
  return slug !== null && known.has(slug) ? slug : null;
}

/** The query string with `term` set to `slug` (or removed for null), in the form `?a=b` or `""`. */
export function withTermParam(search: string, slug: string | null): string {
  return setParam(search, TERM, slug);
}

/** The search text in a query string; "" when absent or blank. */
export function readQueryParam(search: string): string {
  return new URLSearchParams(search).get(QUERY)?.trim() ?? "";
}

/** The query string with `q` set to `query` (or removed when blank). */
export function withQueryParam(search: string, query: string): string {
  return setParam(search, QUERY, query.trim() === "" ? null : query);
}

/** The link that opens `slug` in the panel of the page at `pagePath`: that path with only `?term=<slug>`. */
export function termHref(pagePath: string, slug: string): string {
  return `${pagePath}${withTermParam("", slug)}`;
}
