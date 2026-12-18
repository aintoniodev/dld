// Validates a content directory: `node src/content/cli.ts [dir]` (default `content`).
// Prints every error as `file: message` and exits 1, or a summary and exits 0.
// The embeddings (Terms and vague phrases) are checked by hash only, so no model is loaded here.
import { checkEmbeddings, checkVague, readEmbeddings } from "./embeddings.ts";
import { loadDictionary, type ValidationError } from "./index.ts";

const dir = process.argv[2] ?? "content";
const result = await loadDictionary(dir);

const embeddings = result.ok ? await readEmbeddings(dir) : undefined;
const errors: ValidationError[] = result.ok
  ? [...checkEmbeddings(result.dictionary, embeddings), ...checkVague(result.dictionary, embeddings)]
  : result.errors;

if (!result.ok || errors.length > 0) {
  for (const { file, message } of errors) console.error(`${file}: ${message}`);
  console.error(`\n${errors.length} error(s) in ${dir}`);
  process.exit(1);
}

const { terms, papers, spells, connections } = result.dictionary;
console.log(
  `${dir} is valid: ${terms.length} Terms, ${papers.length} Papers, ${spells.length} Spells, ${connections.length} Connections`,
);
