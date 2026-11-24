import { legendEntries } from "./sections.ts";
import { pagePreferences, type Preferences } from "./preferences.ts";
import { sounds } from "./sounds.ts";
import type { GraphData } from "./types.ts";

interface Props {
  data: GraphData;
  preferences: Preferences;
  onAbout(): void;
}

/** Over the graph's corner: the Section legend (while colouring), and the colour, mute and About controls. */
export function Toolbar({ data, preferences, onAbout }: Props) {
  const { ui } = data;
  const store = pagePreferences();
  const legend = preferences.colourBySection ? legendEntries(data.sections, data.terms) : [];

  const toggleColour = () => {
    store.setColourBySection(!preferences.colourBySection);
    sounds.play("toggle");
  };
  const toggleMute = () => {
    // Unmuting plays the confirmation; muting is silent, so the click itself is the last sound heard.
    store.setMuted(!preferences.muted);
    sounds.play("toggle");
  };
  const openAbout = () => {
    sounds.play("toggle");
    onAbout();
  };

  return (
    <div className="graph-tools">
      {legend.length > 0 && (
        <ul className="legend" aria-label={ui.sectionLegend}>
          {legend.map((entry) => (
            <li key={entry.slug}>
              <span className="legend-swatch" style={{ background: entry.colour }} aria-hidden="true" />
              {entry.title}
            </li>
          ))}
        </ul>
      )}
      <div className="toolbar">
        <button type="button" aria-pressed={preferences.colourBySection} onClick={toggleColour}>
          {ui.colourBySection}
        </button>
        <button type="button" aria-pressed={preferences.muted} onClick={toggleMute}>
          {ui.mute}
        </button>
        <button type="button" aria-haspopup="dialog" onClick={openAbout}>
          {ui.about}
        </button>
      </div>
    </div>
  );
}
