// `pnpm suggest [dir] [--limit N]`: lists the most similar pairs of Terms that are not Connections yet, for the
// Editor to review. A suggestion is never a Connection: one exists only when a Term's English definition links to the
// other (ADR 0003). Reads the committed embeddings; loads no model.
import { checkEmbeddings, readEmbeddings, suggestPairs } from "../src/content/embeddings.ts";
import { loadDictionary } from "../src/content/index.ts";

const args = process.argv.slice(2);
const limitAt = args.indexOf("--limit");
const limit = limitAt === -1 ? 20 : Number(args[limitAt + 1]);
const dir = args.find((arg, i) => !arg.startsWith("--") && i !== limitAt + 1) ?? "content";

const loaded = await loadDictionary(dir);
if (!loaded.ok) {
  for (const { file, message } of loaded.errors) console.error(`${file}: ${message}`);
  process.exit(1);
}
const embeddings = await readEmbeddings(dir);
const problems = checkEmbeddings(loaded.dictionary, embeddings);
if (!embeddings || problems.length > 0) {
  for (const { file, message } of problems) console.error(`${file}: ${message}`);
  process.exit(1);
}

const names = new Map(loaded.dictionary.terms.map((term) => [term.slug, term.name]));
const pairs = suggestPairs(embeddings, loaded.dictionary.connections, limit);
if (pairs.length === 0) console.log("No Term pairs without a Connection.");
for (const { a, b, score } of pairs) {
  console.log(`${score.toFixed(3)}  ${names.get(a)} (${a})  <->  ${names.get(b)} (${b})`);
}
