import type { APIRoute } from "astro";
import { buildLlmsTxt } from "../site/agent-export.ts";
import { loadSiteDictionary } from "../site/dictionary.ts";
import { exportContext } from "../site/export-context.ts";

/** `/llms.txt`: the dictionary for coding agents, in the llmstxt.org format. */
export const GET: APIRoute = async ({ site }) => {
  const dictionary = await loadSiteDictionary();
  return new Response(buildLlmsTxt(dictionary, exportContext(site)), {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
};
