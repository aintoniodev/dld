// `pnpm embed [dir] [--all]`: computes the embedding of every Term that is new or whose text changed and writes
// `<dir>/embeddings.json` (default `content`). Loads the model, so it is run by hand, never in CI or at build time.
// Two indexes: the Terms (English model, about 34 MB) and the vague phrases (multilingual model, about 113 MB). The
// first run downloads each model into node_modules/@huggingface/transformers/.cache.
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import {
  EMBEDDING_MODEL,
  EMBEDDINGS_FILE,
  VAGUE_EMBEDDING_MODEL,
  embeddingInputs,
  readEmbeddings,
  serializeEmbeddings,
  vagueInputs,
  vagueKey,
  type Embeddings,
  type VaguePhrase,
} from "../src/content/embeddings.ts";
import { loadDictionary } from "../src/content/index.ts";
import { createEmbedder, createVagueEmbedder } from "./embedder.ts";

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
  const embed = await createEmbedder();
  const vectors = await embed(todo.map((slug) => inputs.get(slug)!.text));
  todo.forEach((slug, i) => {
    const vector = vectors[i]!;
    dims = vector.length;
    terms[slug] = { hash: inputs.get(slug)!.hash, vector };
  });
}

const phraseInputs = vagueInputs(loaded.dictionary);
const reusableVague = !all && previous?.vague?.model === VAGUE_EMBEDDING_MODEL ? previous.vague : undefined;
const stored = new Map((reusableVague?.phrases ?? []).map((phrase) => [vagueKey(phrase), phrase]));
const phrases: VaguePhrase[] = [];
const phrasesTodo: number[] = [];
for (const input of phraseInputs) {
  const old = stored.get(vagueKey(input));
  if (old && old.hash === input.hash && old.vector.length === reusableVague!.dims) phrases.push(old);
  else {
    phrasesTodo.push(phrases.length);
    phrases.push({ ...input, vector: [] });
  }
}

let vagueDims = reusableVague?.dims ?? 0;
if (phrasesTodo.length > 0) {
  console.log(`Embedding ${phrasesTodo.length} of ${phraseInputs.length} vague phrases with ${VAGUE_EMBEDDING_MODEL}...`);
  const embed = await createVagueEmbedder();
  const vectors = await embed(phrasesTodo.map((i) => phrases[i]!.text));
  phrasesTodo.forEach((i, j) => {
    vagueDims = vectors[j]!.length;
    phrases[i]!.vector = vectors[j]!;
  });
}

const vague = { model: VAGUE_EMBEDDING_MODEL, dims: vagueDims, phrases };
await writeFile(join(dir, EMBEDDINGS_FILE), serializeEmbeddings({ model: EMBEDDING_MODEL, dims, terms, vague }));
console.log(
  `Wrote ${join(dir, EMBEDDINGS_FILE)}: ${inputs.size} Terms, ${todo.length} computed; ${phraseInputs.length} vague phrases, ${phrasesTodo.length} computed.`,
);
