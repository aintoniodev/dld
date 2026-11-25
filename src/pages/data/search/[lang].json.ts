import type { APIRoute, GetStaticPaths } from "astro";
import { LANGS, type Lang } from "../../../content/index.ts";
import { loadSiteDictionary } from "../../../site/dictionary.ts";
import { buildSearchIndex } from "../../../site/search-index.ts";

export const getStaticPaths = (() => LANGS.map((lang) => ({ params: { lang } }))) satisfies GetStaticPaths;

/** `/data/search/es.json`, `/data/search/en.json`: the search index, one record per Term, in one language. */
export const GET: APIRoute = async ({ params }) => {
  const dictionary = await loadSiteDictionary();
  return Response.json(buildSearchIndex(dictionary, params["lang"] as Lang));
};
