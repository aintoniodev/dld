// `pnpm vague --query-file <json> [--k 8] [--content content]`: for each of the user's vague phrases (a JSON array of
// strings, verbatim), the dictionary Terms whose `replaces` or Spell `vague` phrases match it, by words and by meaning, plus
// the nearest Spells and one combined ranking. Loads the multilingual model; prints JSON to stdout.
import { parseArgs } from "node:util";
import { DEFAULT_K, InputError, parsePositiveInt } from "../src/content/spell-tools.ts";
import { parseVagueQueries, searchVague } from "../src/content/vague-search.ts";
import { createVagueEmbedder } from "./embedder.ts";
import { loadContent, loadFreshVague, readJsonFile, run } from "./context.ts";

await run(async () => {
  const { values } = parseArgs({ options: { "query-file": { type: "string" }, k: { type: "string" }, content: { type: "string" } }, strict: true });
  if (!values["query-file"]) throw new InputError("Usage: pnpm vague --query-file <json> [--k 8] [--content content]");
  const k = parsePositiveInt("--k", values.k, DEFAULT_K);
  const dir = values.content ?? "content";
  const queries = parseVagueQueries(await readJsonFile(values["query-file"]));
  const dictionary = await loadContent(dir);
  const index = await loadFreshVague(dir, dictionary);
  const result = await searchVague(queries, index, dictionary.terms, dictionary.spells, await createVagueEmbedder(), k);
  console.log(JSON.stringify(result, null, 2));
});
