// The Papers feed: the address bar and the language toggle follow the Paper on screen.
// Scroll snapping is plain CSS; without this script the feed still scrolls and every link works.
import { LANGS } from "../content/langs.ts";

const feed = document.querySelector<HTMLElement>("[data-papers-feed]");
const items = [...document.querySelectorAll<HTMLElement>(".paper-item")];
const languageLinks = [...document.querySelectorAll<HTMLAnchorElement>("a[data-language]")];

function show(item: HTMLElement) {
  const here = item.getAttribute(`data-href-${document.documentElement.lang}`);
  if (here) history.replaceState(history.state, "", here);
  for (const link of languageLinks) {
    const lang = LANGS.find((candidate) => candidate === link.dataset["language"]);
    const href = lang && item.getAttribute(`data-href-${lang}`);
    if (href) link.setAttribute("href", href);
  }
}

if (feed && items.length > 0) {
  // The Paper the reader first sees is already the page's own; only a different one changes the URL.
  let current = items[0]!;
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting || entry.target === current) continue;
        current = entry.target as HTMLElement;
        show(current);
      }
    },
    { root: feed, threshold: 0.6 },
  );
  for (const item of items) observer.observe(item);
}
