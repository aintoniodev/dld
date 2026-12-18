import { legendItems } from "./sections.ts";
import type { Preferences } from "./preferences.ts";
import type { GraphData } from "./types.ts";

/** Over the graph's corner: the Section legend, while Section colours are on. (The settings menu is in the page header.) */
export function Toolbar({ data, preferences }: { data: GraphData; preferences: Preferences }) {
  const { ui } = data;
  const usedSections = new Set(data.nodes.map((node) => node.section));
  const legend = preferences.colourBySection ? legendItems(data.sections, data.sectionNames, usedSections) : [];
  if (legend.length === 0) return null;

  return (
    <div className="graph-tools">
      <ul className="legend" aria-label={ui.sectionLegend}>
        {legend.map((item) => (
          <li key={item.slug}>
            <span className="legend-swatch" style={{ background: item.colour }} aria-hidden="true" />
            {item.name}
          </li>
        ))}
      </ul>
    </div>
  );
}
