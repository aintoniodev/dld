import type { APIRoute, GetStaticPaths } from "astro";
import { LANGS, type Lang } from "../../content/index.ts";
import { buildGraphData } from "../../site/graph-data.ts";
import { loadSiteDictionary } from "../../site/dictionary.ts";

export const getStaticPaths = (() => LANGS.map((lang) => ({ params: { lang } }))) satisfies GetStaticPaths;

/** `/data/es.json`, `/data/en.json`: the graph index in one language (names, Sections, Connections). */
export const GET: APIRoute = async ({ params }) => {
  const dictionary = await loadSiteDictionary();
  return Response.json(buildGraphData(dictionary, params["lang"] as Lang));
};
