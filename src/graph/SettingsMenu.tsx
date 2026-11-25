import { useEffect, useId, useRef, useState } from "react";
import { THEMES, pagePreferences, type Preferences, type Theme } from "./preferences.ts";
import { sounds } from "./sounds.ts";
import type { UiStrings } from "../site/i18n.ts";

interface Props {
  ui: UiStrings;
  preferences: Preferences;
  onAbout(): void;
}

/**
 * The settings menu: theme, Section colours, sound and About, in one place. A disclosure button
 * (Enter or Space opens it, Esc closes it and gives the focus back), not an ARIA `menu`, because
 * it holds radios and toggles that the reader tabs through.
 */
export function SettingsMenu({ ui, preferences, onAbout }: Props) {
  const [open, setOpen] = useState(false);
  const wrapper = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const menuId = useId();
  const store = pagePreferences();

  // Opening by keyboard or pointer moves the focus into the menu, onto the current theme.
  useEffect(() => {
    if (open) wrapper.current?.querySelector<HTMLElement>("input:checked")?.focus({ preventScroll: true });
  }, [open]);

  // A press anywhere outside closes it.
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && !wrapper.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  const close = () => {
    setOpen(false);
    trigger.current?.focus({ preventScroll: true });
  };

  const themeLabel: Record<Theme, string> = { system: ui.themeSystem, light: ui.themeLight, dark: ui.themeDark };

  return (
    <div
      className="settings"
      ref={wrapper}
      onKeyDown={(event) => {
        if (open && event.key === "Escape") {
          // Only the menu: the Term behind it stays open.
          event.preventDefault();
          close();
        }
      }}
      onBlur={(event) => {
        // Tabbing out of the menu closes it. A null target (a click on a non-focusable area) is the pointer handler's job.
        if (open && event.relatedTarget instanceof Node && !event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <button
        type="button"
        className="settings-button"
        ref={trigger}
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => setOpen(!open)}
      >
        {ui.settings}
      </button>
      {open && (
        <div className="settings-menu" id={menuId} role="group" aria-label={ui.settings}>
          <fieldset className="settings-theme">
            <legend>{ui.theme}</legend>
            {THEMES.map((theme) => (
              <label key={theme}>
                <input
                  type="radio"
                  name="theme"
                  value={theme}
                  checked={preferences.theme === theme}
                  onChange={() => {
                    store.setTheme(theme);
                    sounds.play("toggle");
                  }}
                />
                <span>{themeLabel[theme]}</span>
              </label>
            ))}
          </fieldset>
          <button
            type="button"
            aria-pressed={preferences.colourBySection}
            onClick={() => {
              store.setColourBySection(!preferences.colourBySection);
              sounds.play("toggle");
            }}
          >
            {ui.colourBySection}
          </button>
          <button
            type="button"
            aria-pressed={preferences.muted}
            onClick={() => {
              // Unmuting plays the confirmation; muting is silent, so the click itself is the last sound heard.
              store.setMuted(!preferences.muted);
              sounds.play("toggle");
            }}
          >
            {ui.mute}
          </button>
          <button
            type="button"
            aria-haspopup="dialog"
            onClick={() => {
              sounds.play("toggle");
              // The About dialog gives the focus back to what had it when it opened: make that the menu's button.
              close();
              onAbout();
            }}
          >
            {ui.about}
          </button>
        </div>
      )}
    </div>
  );
}
