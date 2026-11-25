import { Fragment, useEffect, useRef } from "react";
import { INSPIRATION } from "../site/i18n.ts";
import type { UiStrings } from "../site/i18n.ts";

/** The About panel: a modal `<dialog>`, so Esc, focus trapping and focus restore come from the browser. */
export function AboutDialog({ ui, onClose }: { ui: UiStrings; onClose(): void }) {
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const el = dialog.current;
    if (el && !el.open) el.showModal();
  }, []);

  const [before = "", after = ""] = ui.aboutInspiration.split("{link}");

  return (
    <dialog
      className="about"
      ref={dialog}
      aria-labelledby="about-title"
      onClose={onClose}
      onClick={(event) => {
        // A click on the backdrop lands on the dialog element itself, not on its content.
        if (event.target === event.currentTarget) event.currentTarget.close();
      }}
    >
      <div className="about-bar">
        <h2 id="about-title">{ui.about}</h2>
        <button type="button" onClick={() => dialog.current?.close()} aria-label={ui.close}>
          ×
        </button>
      </div>
      <p>{ui.aboutIntro}</p>
      <p>{ui.aboutHow}</p>
      <p>
        <Fragment>
          {before}
          <a href={INSPIRATION.url} rel="noopener noreferrer" target="_blank">
            {INSPIRATION.name}
          </a>
          {after}
        </Fragment>
      </p>
    </dialog>
  );
}
