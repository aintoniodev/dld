// The search pill: reads the language's index, filters as the reader types, lights the matches in the graph
// (`setHighlight`), keeps the query in `?q=` and answers the shortcuts (`/`, Ctrl/Cmd+K, Ctrl/Cmd+F) and Esc.
// Plain DOM, so it works whether or not the graph has mounted.
import { sounds } from "../graph/sounds.ts";
import { closeTerm, getExplorerState, openTerm, setHighlight } from "../graph/store.ts";
import { syncLanguageLinks } from "../site/language-links.ts";
import { readQueryParam, withQueryParam } from "../site/url-state.ts";
import { search, type SearchRecord } from "./match.ts";

/** Wires up the server-rendered search form `form` (see `SearchBox.astro`). Hides it again if the index can't be loaded. */
export async function mountSearch(form: HTMLFormElement) {
  const src = form.dataset["src"];
  const input = form.querySelector<HTMLInputElement>("input");
  const status = form.querySelector<HTMLElement>(".search-status");
  const hint = form.querySelector<HTMLElement>(".search-hint");
  const list = form.querySelector<HTMLElement>(".search-results");
  if (!src || !input || !status || !hint || !list) return;

  let terms: readonly SearchRecord[] | null = null;
  const names = new Map<string, string>();

  const countText = (count: number) => {
    const { countNone = "", countOne = "", countMany = "" } = form.dataset;
    return count === 0 ? countNone : count === 1 ? countOne : countMany.replace("{count}", String(count));
  };

  /** Re-runs the search for the box's text and updates the graph, the count and the result list. */
  const apply = () => {
    const matches = terms ? search(terms, input.value) : null;
    setHighlight(matches);
    const count = matches ? countText(matches.length) : "";
    hint.textContent = count;
    // Screen readers get the names too, so they know what matched without leaving the field.
    status.textContent = matches && matches.length > 0 ? `${count}: ${matches.map((slug) => names.get(slug) ?? slug).join(", ")}` : count;
    form.classList.toggle("has-query", matches !== null);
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

  const clear = () => {
    input.value = "";
    writeUrl();
    apply();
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
  // Back/forward can land on a state with another query.
  addEventListener("popstate", () => {
    input.value = readQueryParam(location.search);
    syncLanguageLinks();
    apply();
  });

  try {
    const response = await fetch(src);
    if (!response.ok) return;
    terms = (await response.json()) as SearchRecord[];
  } catch {
    return;
  }
  for (const { slug, name } of terms) names.set(slug, name);
  form.hidden = false;
  addEventListener("keydown", focusOnShortcut(input));
  // In the capture phase, so the query is cleared before the explorer's own Esc (which closes the panel) sees the key.
  addEventListener("keydown", undoOnEscape(input, clear), true);
  syncLanguageLinks();
  apply();
}

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));

/** A keydown listener that focuses `input` on `/` (outside text fields), Ctrl/Cmd+K and Ctrl/Cmd+F. */
function focusOnShortcut(input: HTMLInputElement) {
  return (event: KeyboardEvent) => {
    if (event.defaultPrevented || event.altKey || document.querySelector("dialog[open]")) return;
    const chord = (event.ctrlKey || event.metaKey) && (event.key.toLowerCase() === "k" || event.key.toLowerCase() === "f");
    // `/` needs Shift on some keyboards (e.g. Spanish), so only the other modifiers rule it out.
    const slash = event.key === "/" && !event.ctrlKey && !event.metaKey && !isTyping(event.target);
    if (!chord && !slash) return;
    event.preventDefault();
    input.focus();
    input.select();
  };
}

/**
 * Esc undoes the last thing, wherever the focus is: first the query, then the open panel, then (from the field) the focus.
 * The settings menu and the About dialog own Esc while they are open.
 */
function undoOnEscape(input: HTMLInputElement, clear: () => void) {
  return (event: KeyboardEvent) => {
    if (event.key !== "Escape" || event.defaultPrevented || document.querySelector("dialog[open]")) return;
    if (event.target instanceof Element && event.target.closest(".settings")) return;
    if (input.value !== "") {
      event.preventDefault(); // the browser's own Esc would clear a search field a second time
      clear();
    } else if (document.activeElement === input) {
      event.preventDefault();
      if (getExplorerState().selected) closeTerm();
      else input.blur();
    }
  };
}
