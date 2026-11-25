// The site's only door to the content: everything is built from the content module's Dictionary.
import { loadDictionary, type Dictionary } from "../content/index.ts";

/** Directory holding the Dictionary's files; overridable so tests can build against fixtures. */
const contentDir = process.env["DLD_CONTENT_DIR"] ?? "content";

/** Loads the Dictionary, or throws one error listing every validation problem (which fails the build). */
export async function loadSiteDictionary(dir = contentDir): Promise<Dictionary> {
  const result = await loadDictionary(dir);
  if (result.ok) return result.dictionary;
  const lines = result.errors.map(({ file, message }) => `  ${file}: ${message}`);
  throw new Error(`Content in ${dir} is invalid (${result.errors.length} error(s)):\n${lines.join("\n")}`);
}
