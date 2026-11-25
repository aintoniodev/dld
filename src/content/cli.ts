// Validates a content directory: `node src/content/cli.ts [dir]` (default `content`).
// Prints every error as `file: message` and exits 1, or a summary and exits 0.
import { loadDictionary } from "./index.ts";

const dir = process.argv[2] ?? "content";
const result = await loadDictionary(dir);

if (!result.ok) {
  for (const { file, message } of result.errors) console.error(`${file}: ${message}`);
  console.error(`\n${result.errors.length} error(s) in ${dir}`);
  process.exit(1);
}

const { terms, papers, connections } = result.dictionary;
console.log(
  `${dir} is valid: ${terms.length} Terms, ${papers.length} Papers, ${connections.length} Connections`,
);
