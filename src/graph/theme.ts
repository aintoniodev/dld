import type { Theme } from "./preferences.ts";

/** Puts the reader's theme on the page: `light` or `dark` overrides the system, `system` leaves it to the browser. */
export function applyTheme(root: HTMLElement, theme: Theme) {
  if (theme === "system") root.removeAttribute("data-theme");
  else root.setAttribute("data-theme", theme);
}
