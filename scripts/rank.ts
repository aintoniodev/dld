// `pnpm rank --pool-file <json> [--c 1.4142] [--lambda 0.7] [--size <k>] [--content content]`: scores a pool of
// candidate Terms (relevance plus an exploration bonus for Terms few Spells have cast), then picks greedily by
// maximal marginal relevance so near-duplicates are not both chosen. Loads the model only for items without a slug.
import { parseArgs } from "node:util";
import { DEFAULT_C, DEFAULT_LAMBDA, InputError, buildCandidates, castCounts, parseNumber, parsePool, parsePositiveInt, rankCandidates, type Embedder } from "../src/content/spell-tools.ts";
import { loadContent, loadFreshEmbeddings, readJsonFile, run } from "./context.ts";

await run(async () => {
  const { values } = parseArgs({
    options: { "pool-file": { type: "string" }, c: { type: "string" }, lambda: { type: "string" }, size: { type: "string" }, content: { type: "string" } },
    strict: true,
  });
  if (!values["pool-file"]) throw new InputError("Usage: pnpm rank --pool-file <json> [--c 1.4142] [--lambda 0.7] [--size <k>] [--content content]");
  const c = parseNumber("--c", values.c, DEFAULT_C, 0, Infinity);
  const lambda = parseNumber("--lambda", values.lambda, DEFAULT_LAMBDA, 0, 1);
  const size = values.size === undefined ? undefined : parsePositiveInt("--size", values.size, 1);
  const dir = values.content ?? "content";
  const pool = parsePool(await readJsonFile(values["pool-file"]));
  const dictionary = await loadContent(dir);
  const embeddings = await loadFreshEmbeddings(dir, dictionary);
  // The model is only loaded when some item has no stored vector.
  let loading: Promise<Embedder> | undefined;
  const embed: Embedder = async (texts) => {
    loading ??= import("./embedder.ts").then((m) => m.createEmbedder());
    return (await loading)(texts);
  };
  const candidates = await buildCandidates(pool, embeddings, castCounts(dictionary.spells), embed);
  console.log(JSON.stringify(rankCandidates(candidates, { c, lambda, N: dictionary.spells.length, size }), null, 2));
});
