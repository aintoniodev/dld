// The settings menu in every page's header: theme, Section colours (on the page with the graph), sound and About.
// The markup is server-rendered (`SettingsMenu.astro`); this makes it work, keeping the menu, the page's theme and
// the graph's Section colours in step through the shared preferences.
import { THEMES, pagePreferences, type Preferences } from "../graph/preferences.ts";
import { sounds } from "../graph/sounds.ts";
import { applyTheme } from "../graph/theme.ts";

const root = document.querySelector<HTMLElement>("[data-settings]");

if (root) {
  const trigger = root.querySelector<HTMLButtonElement>(".settings-button")!;
  const menu = root.querySelector<HTMLElement>(".settings-menu")!;
  const about = root.querySelector<HTMLDialogElement>("dialog.about")!;
  const radios = [...root.querySelectorAll<HTMLInputElement>("input[name=theme]")];
  const colour = root.querySelector<HTMLButtonElement>("[data-setting=colour]")!;
  const mute = root.querySelector<HTMLButtonElement>("[data-setting=mute]")!;
  const store = pagePreferences();

  const isOpen = () => !menu.hidden;
  const open = () => {
    menu.hidden = false;
    trigger.setAttribute("aria-expanded", "true");
    // Opening by keyboard or pointer moves the focus into the menu, onto the current theme.
    root.querySelector<HTMLElement>("input:checked")?.focus({ preventScroll: true });
  };
  const close = () => {
    menu.hidden = true;
    trigger.setAttribute("aria-expanded", "false");
    trigger.focus({ preventScroll: true });
  };

  const render = ({ theme, colourBySection, muted }: Preferences) => {
    applyTheme(document.documentElement, theme);
    for (const radio of radios) radio.checked = radio.value === theme;
    colour.setAttribute("aria-pressed", String(colourBySection));
    mute.setAttribute("aria-pressed", String(muted));
  };
  render(store.get());
  store.subscribe(() => render(store.get()));

  trigger.addEventListener("click", () => (isOpen() ? close() : open()));

  for (const radio of radios) {
    radio.addEventListener("change", () => {
      const theme = THEMES.find((candidate) => candidate === radio.value);
      if (!theme) return;
      store.setTheme(theme);
      sounds.play("toggle");
    });
  }
  colour.addEventListener("click", () => {
    store.setColourBySection(!store.get().colourBySection);
    sounds.play("toggle");
  });
  mute.addEventListener("click", () => {
    // Unmuting plays the confirmation; muting is silent, so the click itself is the last sound heard.
    store.setMuted(!store.get().muted);
    sounds.play("toggle");
  });
  root.querySelector("[data-setting=about]")!.addEventListener("click", () => {
    sounds.play("toggle");
    // The dialog gives the focus back to what had it when it opened: make that the menu's button.
    close();
    about.showModal();
  });

  // The About panel is a modal `<dialog>`: Esc, focus trapping and focus restore come from the browser.
  root.querySelector("[data-about-close]")!.addEventListener("click", () => about.close());
  about.addEventListener("click", (event) => {
    // A click on the backdrop lands on the dialog element itself, not on its content.
    if (event.target === about) about.close();
  });

  root.addEventListener("keydown", (event) => {
    if (isOpen() && event.key === "Escape" && !about.open) {
      // Only the menu: the Term behind it stays open.
      event.preventDefault();
      close();
    }
  });
  // Tabbing out of the menu closes it. A null target (a click on a non-focusable area) is the pointer handler's job.
  root.addEventListener("focusout", (event) => {
    if (isOpen() && event.relatedTarget instanceof Node && !root.contains(event.relatedTarget)) {
      menu.hidden = true;
      trigger.setAttribute("aria-expanded", "false");
    }
  });
  // A press anywhere outside closes it.
  document.addEventListener("pointerdown", (event) => {
    if (isOpen() && event.target instanceof Node && !root.contains(event.target)) {
      menu.hidden = true;
      trigger.setAttribute("aria-expanded", "false");
    }
  });

  root.hidden = false;
}
