import { useEffect, useRef, type CSSProperties, type MouseEvent } from "react";
import { renderTermBlocks, type TermBlockView } from "../site/term-blocks.ts";
import { adjacentSlug, formatPosition, positionOf } from "./model.ts";
import { PanelPager } from "./PanelPager.tsx";
import { sectionPanel } from "./sections.ts";
import { TermActions } from "./TermActions.tsx";
import type { GraphData } from "./types.ts";

interface Props {
  data: GraphData;
  slug: string;
  /** Show the one-time ← → hint. */
  hint: boolean;
  onOpen(slug: string): void;
  onClose(): void;
}

const VIEW: TermBlockView = { classPrefix: "panel", idPrefix: "panel", headingLevel: 3 };

/** The slide-over panel: the Term's whole entry in the copied layout, with its pager. */
export function TermPanel({ data, slug, hint, onOpen, onClose }: Props) {
  const { ui } = data;
  const term = data.terms[slug];
  const root = useRef<HTMLElement>(null);
  const previous = adjacentSlug(data.order, slug, -1);
  const next = adjacentSlug(data.order, slug, 1);

  // A new Term starts at the top of the panel.
  useEffect(() => {
    root.current?.scrollTo({ top: 0 });
  }, [slug]);

  if (!term) return null;
  const nameOf = (other: string | undefined): [string, string] | undefined => {
    const name = other === undefined ? undefined : data.terms[other]?.name;
    return other !== undefined && name !== undefined ? [other, name] : undefined;
  };
  // With Section colours on, the panel takes its Section's colour (`.by-section .panel` in the styles).
  const { background, ink } = sectionPanel(Math.max(0, data.sections.indexOf(term.section)));
  const tint = { "--panel-bg": background, "--panel-ink": ink } as CSSProperties;

  // Links to other Terms are real URLs (so they open in a new tab), but a plain click stays in the panel.
  const followTermLinks = (event: MouseEvent) => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = (event.target as Element).closest<HTMLAnchorElement>("a[data-term]");
    if (!link) return;
    event.preventDefault();
    onOpen(link.dataset["term"]!);
  };

  return (
    <aside className="panel" aria-label={ui.panelLabel} ref={root} tabIndex={-1} style={tint} onClick={followTermLinks}>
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
        <PanelPager ui={ui} previous={nameOf(previous)} next={nameOf(next)} onOpen={onOpen} />
      </div>

      {hint && <p className="panel-hint">{ui.arrowHint}</p>}
    </aside>
  );
}
