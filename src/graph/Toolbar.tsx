import { legendEntries } from "./sections.ts";
import { SettingsMenu } from "./SettingsMenu.tsx";
import type { Preferences } from "./preferences.ts";
import type { GraphData } from "./types.ts";

interface Props {
  data: GraphData;
  preferences: Preferences;
  onAbout(): void;
}

/** Over the graph's corner: the Section legend (while colouring) and the settings menu. */
export function Toolbar({ data, preferences, onAbout }: Props) {
  const { ui } = data;
  const legend = preferences.colourBySection ? legendEntries(data.sections, data.terms) : [];

  return (
    <div className="graph-tools">
      {legend.length > 0 && (
        <ul className="legend" aria-label={ui.sectionLegend}>
          {legend.map((entry) => (
            <li key={entry.slug}>
              <span className="legend-swatch" style={{ background: entry.colour }} aria-hidden="true" />
              {entry.name}
            </li>
          ))}
        </ul>
      )}
      <SettingsMenu ui={ui} preferences={preferences} onAbout={onAbout} />
    </div>
  );
}
