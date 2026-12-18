import type { CSSProperties } from "react";
import { renderTermBlocks, type TermBlockView } from "../site/term-blocks.ts";
import { adjacentSlug, formatPosition, positionOf } from "./model.ts";
import { PanelPager } from "./PanelPager.tsx";
import { sectionPanel } from "./sections.ts";
import { TermActions } from "./TermActions.tsx";
import { usePanelTerm } from "./usePanelTerm.ts";
import type { GraphData } from "./types.ts";

const VIEW: TermBlockView = { classPrefix: "panel", idPrefix: "panel", headingLevel: 3 };

const nodeOf = (data: GraphData, slug: string) => data.nodes.find((node) => node.slug === slug);

/** The Section's colours for the panel; they apply when Section colours are on (`.by-section .panel` in the styles). */
export function panelTint(data: GraphData, slug: string): CSSProperties | undefined {
  const node = nodeOf(data, slug);
  if (!node) return undefined;
  const { background, ink } = sectionPanel(Math.max(0, data.sections.indexOf(node.section)));
  return { "--panel-bg": background, "--panel-ink": ink } as CSSProperties;
}

/** The inside of a Term's panel: its bar (Section, counter, close), the whole Term and its pager. Shared by the slide-over and the phone carousel. */
export function TermPanelSheet({ data, slug, hint, onOpen, onClose }: { data: GraphData; slug: string; hint?: string; onOpen(slug: string): void; onClose(): void }) {
  const { ui } = data;
  const { term, loading, error } = usePanelTerm(data.termBase, slug);
  const node = nodeOf(data, slug);
  if (!node) return null;
  const nameOf = (other: string | undefined): [string, string] | undefined => {
    const name = other === undefined ? undefined : nodeOf(data, other)?.name;
    return other !== undefined && name !== undefined ? [other, name] : undefined;
  };
  const pager = (
    <PanelPager ui={ui} previous={nameOf(adjacentSlug(data.order, slug, -1))} next={nameOf(adjacentSlug(data.order, slug, 1))} onOpen={onOpen} />
  );

  return (
    <>
      <div className="panel-bar">
        <p className="panel-meta">
          <span className="panel-section">{data.sectionNames[node.section] ?? node.section}</span>
          <span className="panel-position">
            <span className="panel-swipe" aria-hidden="true">‹ </span>
            {formatPosition(positionOf(data.order, slug))}
            <span className="panel-swipe" aria-hidden="true"> ›</span>
          </span>
        </p>
        <button type="button" className="panel-close" onClick={onClose} aria-label={ui.close}>
          ×
        </button>
      </div>

      {term ? (
        <div className="panel-body">
          {hint && <p className="panel-hint">{hint}</p>}
          <h2 className="panel-name">{term.name}</h2>
          <div className="panel-blocks" dangerouslySetInnerHTML={{ __html: renderTermBlocks(term.blocks, { ...VIEW, idPrefix: `panel-${slug}` }) }} />
          <a className="panel-full" href={term.pageHref}>
            {ui.readFullEntry}
          </a>
          <TermActions key={slug} ui={ui} term={term} pageHrefOf={(other) => nodeOf(data, other)?.pageHref ?? term.pageHref} />
          {pager}
        </div>
      ) : (
        // The Term's own JSON is still on its way (or failed): the bar above already names it, and the
        // body repeats that name — from the index, never the previous Term — with the way to its page.
        <div className="panel-body" aria-busy={loading || undefined}>
          <h2 className="panel-name">{node.name}</h2>
          <a className="panel-full" href={node.pageHref}>
            {ui.readFullEntry}
          </a>
          {loading && <p className="panel-status">{ui.loading}…</p>}
          {pager}
        </div>
      )}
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
