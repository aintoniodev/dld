// The search box: reads the language's index, filters as the reader types, lights the matches in the graph
// (`setHighlight`) and keeps the query in `?q=`. Plain DOM, so it works whether or not the graph has mounted.
import { sounds } from "../graph/sounds.ts";
import { openTerm, setHighlight } from "../graph/store.ts";
import { syncLanguageLinks } from "../site/language-links.ts";
import { readQueryParam, search, withQueryParam, type SearchEntry } from "./match.ts";

/** Wires up the server-rendered search form `form` (see `SearchBox.astro`). Hides it again if the index can't be loaded. */
export async function mountSearch(form: HTMLFormElement) {
  const src = form.dataset["src"];
  const input = form.querySelector<HTMLInputElement>("input");
  const status = form.querySelector<HTMLElement>(".search-status");
  const list = form.querySelector<HTMLElement>(".search-results");
  if (!src || !input || !status || !list) return;

  let entries: readonly SearchEntry[] | null = null;
  const names = new Map<string, string>();

  const countText = (count: number) => {
    const { countNone = "", countOne = "", countMany = "" } = form.dataset;
    return count === 0 ? countNone : count === 1 ? countOne : countMany.replace("{count}", String(count));
  };

  /** Re-runs the search for the box's text and updates the graph, the count and the result list. */
  const apply = () => {
    const matches = entries ? search(entries, input.value) : null;
    setHighlight(matches);
    status.textContent = matches ? countText(matches.length) : "";
    list.replaceChildren(
      ...(matches ?? []).map((slug) => {
        const item = document.createElement("li");
        const button = document.createElement("button");
        button.type = "button";
        button.dataset["term"] = slug;
        button.textContent = names.get(slug) ?? slug;
        item.append(button);
        return item;
      }),
    );
    list.hidden = !matches || matches.length === 0;
  };

  const writeUrl = () => {
    history.replaceState(history.state, "", `${location.pathname}${withQueryParam(location.search, input.value)}${location.hash}`);
    syncLanguageLinks();
  };

  input.value = readQueryParam(location.search);
  input.addEventListener("input", () => {
    sounds.play("type");
    writeUrl();
    apply();
  });
  list.addEventListener("click", (event) => {
    const slug = (event.target as Element).closest<HTMLElement>("button[data-term]")?.dataset["term"];
    if (slug) openTerm(slug);
  });
  // Enter opens the best match.
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const first = list.querySelector<HTMLElement>("button[data-term]")?.dataset["term"];
    if (first) openTerm(first);
  });
  // Back/forward can land on an entry with another query.
  addEventListener("popstate", () => {
    input.value = readQueryParam(location.search);
    syncLanguageLinks();
    apply();
  });

  try {
    const response = await fetch(src);
    if (!response.ok) return;
    entries = (await response.json()) as SearchEntry[];
  } catch {
    return;
  }
  for (const { slug, name } of entries) names.set(slug, name);
  form.hidden = false;
  syncLanguageLinks();
  apply();
}
