// Remembers the reader's language. The toggle is a plain link (it works without JavaScript);
// this script only stores the choice and applies it when the reader lands on the default-language URL.
import { LANGUAGE_STORAGE_KEY } from "../site/i18n.ts";
import { safeStorage } from "../site/storage.ts";

const storage = safeStorage();

const links = [...document.querySelectorAll<HTMLAnchorElement>("a[data-language]")];

for (const link of links) {
  link.addEventListener("click", () => storage.set(LANGUAGE_STORAGE_KEY, link.dataset["language"]!));
}

const { defaultLanguage, language } = document.documentElement.dataset;
const stored = storage.get(LANGUAGE_STORAGE_KEY);
if (language === defaultLanguage && stored && stored !== language) {
  const target = links.find((link) => link.dataset["language"] === stored);
  if (target) location.replace(target.href.split("?")[0] + location.search + location.hash);
}
