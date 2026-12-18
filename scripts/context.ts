// What `pnpm neighbors`, `pnpm rank`, `pnpm vague` and `pnpm concentration` read: the Dictionary, and the embeddings when they are fresh.
import { readFile } from "node:fs/promises";
import { checkEmbeddings, checkVague, readEmbeddings, type Embeddings, type VagueIndex } from "../src/content/embeddings.ts";
import { loadDictionary, type Dictionary } from "../src/content/index.ts";
import { InputError } from "../src/content/spell-tools.ts";

export async function loadContent(dir: string): Promise<Dictionary> {
  const loaded = await loadDictionary(dir);
  if (!loaded.ok) {
    const lines = loaded.errors.map(({ file, message }) => `${file}: ${message}`).join("\n");
    throw new InputError(`${lines}\n\nFix the content first (pnpm validate).`);
  }
  return loaded.dictionary;
}

/** The embeddings, or an error naming every stale or missing vector. */
export async function loadFreshEmbeddings(dir: string, dictionary: Dictionary): Promise<Embeddings> {
  const embeddings = await readEmbeddings(dir);
  const problems = checkEmbeddings(dictionary, embeddings);
  if (!embeddings || problems.length > 0) {
    const lines = problems.map(({ file, message }) => `${file}: ${message}`).join("\n");
    throw new InputError(`The embeddings are not up to date:\n${lines}`);
  }
  return embeddings;
}

/** The phrase index, or an error naming every stale or missing phrase vector. */
export async function loadFreshVague(dir: string, dictionary: Dictionary): Promise<VagueIndex> {
  const embeddings = await readEmbeddings(dir);
  const problems = embeddings ? checkVague(dictionary, embeddings) : [{ file: "embeddings.json", message: "Missing embeddings.json: run pnpm embed" }];
  if (!embeddings?.vague || problems.length > 0) {
    const lines = problems.map(({ file, message }) => `${file}: ${message}`).join("\n");
    throw new InputError(`The vague-phrase index is not up to date:\n${lines}`);
  }
  return embeddings.vague;
}

export async function readJsonFile(path: string): Promise<unknown> {
  let text: string;
  try {
    text = await readFile(path, "utf8");
  } catch (e) {
    throw new InputError(`Cannot read ${path}: ${(e as Error).message}`);
  }
  try {
    return JSON.parse(text);
  } catch (e) {
    throw new InputError(`${path} is not valid JSON: ${(e as Error).message}`);
  }
}

/** Runs a CLI body; an `InputError` prints its message and exits 1, anything else is rethrown. */
export async function run(body: () => Promise<void>): Promise<void> {
  try {
    await body();
  } catch (e) {
    if (e instanceof InputError) {
      console.error(`error: ${e.message}`);
      process.exit(1);
    }
    throw e;
  }
}
