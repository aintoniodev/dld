import type { Theme } from "./preferences.ts";

/** Puts the reader's theme on the page, as `data-theme` on the root. */
export function applyTheme(root: HTMLElement, theme: Theme) {
  root.setAttribute("data-theme", theme);
}
