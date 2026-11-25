import type { CSSProperties } from "react";
import { renderTermBlocks, type TermBlockView } from "../site/term-blocks.ts";
import { adjacentSlug, formatPosition, positionOf } from "./model.ts";
import { PanelPager } from "./PanelPager.tsx";
import { sectionPanel } from "./sections.ts";
import { TermActions } from "./TermActions.tsx";
import type { GraphData } from "./types.ts";

const VIEW: TermBlockView = { classPrefix: "panel", idPrefix: "panel", headingLevel: 3 };

/** The Section's colours for the panel; they apply when Section colours are on (`.by-section .panel` in the styles). */
export function panelTint(data: GraphData, slug: string): CSSProperties | undefined {
  const term = data.terms[slug];
  if (!term) return undefined;
  const { background, ink } = sectionPanel(Math.max(0, data.sections.indexOf(term.section)));
  return { "--panel-bg": background, "--panel-ink": ink } as CSSProperties;
}

/** The inside of a Term's panel: its bar (Section, counter, close), its whole entry and its pager. Shared by the slide-over and the phone carousel. */
export function TermPanelSheet({ data, slug, onOpen, onClose }: { data: GraphData; slug: string; onOpen(slug: string): void; onClose(): void }) {
  const { ui } = data;
  const term = data.terms[slug];
  if (!term) return null;
  const nameOf = (other: string | undefined): [string, string] | undefined => {
    const name = other === undefined ? undefined : data.terms[other]?.name;
    return other !== undefined && name !== undefined ? [other, name] : undefined;
  };

  return (
    <>
      <div className="panel-bar">
        <p className="panel-meta">
          <span className="panel-section">{term.sectionName}</span>
          <span className="panel-position">{formatPosition(positionOf(data.order, slug))}</span>
        </p>
        <button type="button" className="panel-close" onClick={onClose} aria-label={ui.close}>
          ×
        </button>
      </div>

      {/* Keyed by Term, so each Term's blocks are revealed afresh while the panel itself stays put. */}
      <div className="panel-body" key={slug}>
        <h2 className="panel-name">{term.name}</h2>
        <div className="panel-blocks" dangerouslySetInnerHTML={{ __html: renderTermBlocks(term.blocks, VIEW) }} />
        <a className="panel-full" href={term.pageHref}>
          {ui.readFullEntry}
        </a>
        <TermActions ui={ui} term={term} pageHrefOf={(other) => data.terms[other]?.pageHref ?? term.pageHref} />
        <PanelPager ui={ui} previous={nameOf(adjacentSlug(data.order, slug, -1))} next={nameOf(adjacentSlug(data.order, slug, 1))} onOpen={onOpen} />
      </div>
    </>
  );
}

/** Links to other Terms are real URLs (so they open in a new tab), but a plain click stays in the panel. */
export function followTermLinks(onOpen: (slug: string) => void) {
  return (event: { defaultPrevented: boolean; button: number; metaKey: boolean; ctrlKey: boolean; shiftKey: boolean; altKey: boolean; target: EventTarget; preventDefault(): void }) => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = (event.target as Element).closest<HTMLAnchorElement>("a[data-term]");
    if (!link) return;
    event.preventDefault();
    onOpen(link.dataset["term"]!);
  };
}
