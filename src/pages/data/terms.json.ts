import type { APIRoute } from "astro";
import { buildTermsExport } from "../../site/agent-export.ts";
import { loadSiteDictionary, loadSiteEmbeddings } from "../../site/dictionary.ts";
import { exportContext } from "../../site/export-context.ts";

/** `/data/terms.json`: every Term and Spell in both languages, for coding agents. */
export const GET: APIRoute = async ({ site }) => {
  const dictionary = await loadSiteDictionary();
  const embeddings = await loadSiteEmbeddings();
  return Response.json(buildTermsExport(dictionary, embeddings, exportContext(site)));
};
