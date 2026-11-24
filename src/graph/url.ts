// URL state for the open Term: `?term=<slug>`. Other query parameters (e.g. `q` for search) are left alone.

/** The open Term's slug, or null if the query string names none or names an unknown Term. */
export function readTermParam(search: string, known: ReadonlySet<string>): string | null {
  const slug = new URLSearchParams(search).get("term");
  return slug !== null && known.has(slug) ? slug : null;
}

/** The query string with `term` set to `slug` (or removed for null), in the form `?a=b` or `""`. */
export function withTermParam(search: string, slug: string | null): string {
  const params = new URLSearchParams(search);
  if (slug === null) params.delete("term");
  else params.set("term", slug);
  const text = params.toString();
  return text ? `?${text}` : "";
}
