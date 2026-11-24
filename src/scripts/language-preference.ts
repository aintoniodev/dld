// Remembers the reader's language. The toggle is a plain link (it works without JavaScript);
// this script only stores the choice and applies it when the reader lands on the default-language URL.
import { LANGUAGE_STORAGE_KEY } from "../site/i18n.ts";

function read(): string | null {
  try {
    return localStorage.getItem(LANGUAGE_STORAGE_KEY);
  } catch {
    return null;
  }
}

function write(lang: string) {
  try {
    localStorage.setItem(LANGUAGE_STORAGE_KEY, lang);
  } catch {
    // Storage can be blocked; the toggle still navigates.
  }
}

const links = [...document.querySelectorAll<HTMLAnchorElement>("a[data-language]")];

for (const link of links) {
  link.addEventListener("click", () => write(link.dataset["language"]!));
}

const { defaultLanguage, language } = document.documentElement.dataset;
const stored = read();
if (language === defaultLanguage && stored && stored !== language) {
  const target = links.find((link) => link.dataset["language"] === stored);
  if (target) location.replace(target.href.split("?")[0] + location.search + location.hash);
}
