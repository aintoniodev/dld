import type { GraphData } from "./types.ts";

interface Props {
  ui: GraphData["ui"];
  /** The neighbours in Section order, as `[slug, name]`; absent at either end of the dictionary. */
  previous: [slug: string, name: string] | undefined;
  next: [slug: string, name: string] | undefined;
  onOpen(slug: string): void;
}

function Name({ name }: { name: string }) {
  // The name rolls in on mount and rolls over on hover (see `.roll` in the styles).
  return (
    <span className="roll pager-name" data-roll={name}>
      <span>{name}</span>
    </span>
  );
}

/** The panel's last block: the previous and next Terms in Section order. Both stop at the ends of the dictionary. */
export function PanelPager({ ui, previous, next, onOpen }: Props) {
  return (
    <nav className="panel-pager" aria-label={ui.termNavigation}>
      <button type="button" className="pager-previous" disabled={!previous} onClick={() => previous && onOpen(previous[0])}>
        <span className="pager-direction">← {ui.previous}</span>
        {previous && <Name name={previous[1]} />}
      </button>
      <button type="button" className="pager-next" disabled={!next} onClick={() => next && onOpen(next[0])}>
        <span className="pager-direction">{ui.next} →</span>
        {next && <Name name={next[1]} />}
      </button>
    </nav>
  );
}
