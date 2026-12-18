import type { APIRoute, GetStaticPaths } from "astro";
import { LANGS, type Lang } from "../../../../content/index.ts";
import { buildPanelTerm } from "../../../../site/graph-data.ts";
import { loadSiteDictionary } from "../../../../site/dictionary.ts";

export const getStaticPaths = (async () => {
  const { terms } = await loadSiteDictionary();
  return LANGS.flatMap((lang) => terms.map((term) => ({ params: { lang, slug: term.slug } })));
}) satisfies GetStaticPaths;

/** `/data/es/terms/attention.json`: one Term's panel content, fetched when the Term is opened. */
export const GET: APIRoute = async ({ params }) => {
  const dictionary = await loadSiteDictionary();
  const term = dictionary.terms.find((candidate) => candidate.slug === params["slug"]);
  if (!term) return new Response("Not found", { status: 404 });
  return Response.json(buildPanelTerm(dictionary, params["lang"] as Lang, term));
};
