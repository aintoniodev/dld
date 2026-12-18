// `pnpm concentration [--content content]`: how concentrated the Spells' casts are on a few Terms. Flags the
// dictionary when the most-cast 10% of Terms account for over half of all casts. Loads no model; prints JSON.
import { parseArgs } from "node:util";
import { concentration } from "../src/content/spell-tools.ts";
import { loadContent, run } from "./context.ts";

await run(async () => {
  const { values } = parseArgs({ options: { content: { type: "string" } }, strict: true });
  const dictionary = await loadContent(values.content ?? "content");
  console.log(JSON.stringify(concentration(dictionary.spells, dictionary.terms.length), null, 2));
});
