// `pnpm embed [dir] [--all]`: computes the embedding of every Term that is new or whose text changed and writes
// `<dir>/embeddings.json` (default `content`). Loads the model, so it is run by hand, never in CI or at build time.
// The first run downloads the model (about 34 MB) into node_modules/@huggingface/transformers/.cache.
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { pipeline } from "@huggingface/transformers";
import {
  EMBEDDING_MODEL,
  EMBEDDINGS_FILE,
  embeddingInputs,
  readEmbeddings,
  roundVector,
  serializeEmbeddings,
  type Embeddings,
} from "../src/content/embeddings.ts";
import { loadDictionary } from "../src/content/index.ts";

const args = process.argv.slice(2);
const all = args.includes("--all");
const dir = args.find((arg) => !arg.startsWith("--")) ?? "content";

const loaded = await loadDictionary(dir);
if (!loaded.ok) {
  for (const { file, message } of loaded.errors) console.error(`${file}: ${message}`);
  console.error("\nFix the content before computing embeddings.");
  process.exit(1);
}

const inputs = embeddingInputs(loaded.dictionary);
const previous = all ? undefined : await readEmbeddings(dir);
const reusable = previous?.model === EMBEDDING_MODEL ? previous : undefined;

const terms: Embeddings["terms"] = {};
const todo: string[] = [];
for (const [slug, { hash }] of inputs) {
  const old = reusable?.terms[slug];
  if (old && old.hash === hash) terms[slug] = old;
  else todo.push(slug);
}

let dims = reusable?.dims ?? 0;
if (todo.length > 0) {
  console.log(`Embedding ${todo.length} of ${inputs.size} Terms with ${EMBEDDING_MODEL}...`);
  const extractor = await pipeline("feature-extraction", EMBEDDING_MODEL, { dtype: "q8" });
  for (const slug of todo) {
    const { text, hash } = inputs.get(slug)!;
    const output = await extractor(text, { pooling: "cls", normalize: true });
    const vector = roundVector(output.tolist()[0] as number[]);
    dims = vector.length;
    terms[slug] = { hash, vector };
  }
}

await writeFile(join(dir, EMBEDDINGS_FILE), serializeEmbeddings({ model: EMBEDDING_MODEL, dims, terms }));
console.log(`Wrote ${join(dir, EMBEDDINGS_FILE)}: ${inputs.size} Terms, ${todo.length} computed.`);
