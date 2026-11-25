import { legendEntries } from "./sections.ts";
import type { Preferences } from "./preferences.ts";
import type { GraphData } from "./types.ts";

/** Over the graph's corner: the Section legend, while Section colours are on. (The settings menu is in the page header.) */
export function Toolbar({ data, preferences }: { data: GraphData; preferences: Preferences }) {
  const { ui } = data;
  const legend = preferences.colourBySection ? legendEntries(data.sections, data.terms) : [];
  if (legend.length === 0) return null;

  return (
    <div className="graph-tools">
      <ul className="legend" aria-label={ui.sectionLegend}>
        {legend.map((entry) => (
          <li key={entry.slug}>
            <span className="legend-swatch" style={{ background: entry.colour }} aria-hidden="true" />
            {entry.name}
          </li>
        ))}
      </ul>
    </div>
  );
}
