// `pnpm neighbors --query-file <json> [--k 8] [--content content]`: for each `{name, definition}` in the file, the k
// dictionary Terms nearest by cosine, with how many Spells have cast each (`n`). Loads the model; prints JSON to stdout.
import { parseArgs } from "node:util";
import { EMBEDDING_MODEL } from "../src/content/embeddings.ts";
import { DEFAULT_K, InputError, castCounts, findNeighbours, parsePositiveInt, parseQueries } from "../src/content/spell-tools.ts";
import { createEmbedder } from "./embedder.ts";
import { loadContent, loadFreshEmbeddings, readJsonFile, run } from "./context.ts";

await run(async () => {
  const { values } = parseArgs({ options: { "query-file": { type: "string" }, k: { type: "string" }, content: { type: "string" } }, strict: true });
  if (!values["query-file"]) throw new InputError("Usage: pnpm neighbors --query-file <json> [--k 8] [--content content]");
  const k = parsePositiveInt("--k", values.k, DEFAULT_K);
  const dir = values.content ?? "content";
  const queries = parseQueries(await readJsonFile(values["query-file"]));
  const dictionary = await loadContent(dir);
  const embeddings = await loadFreshEmbeddings(dir, dictionary);
  const results = await findNeighbours(queries, embeddings, dictionary.terms, castCounts(dictionary.spells), await createEmbedder(), k);
  console.log(JSON.stringify({ model: EMBEDDING_MODEL, N: dictionary.spells.length, results }, null, 2));
});
