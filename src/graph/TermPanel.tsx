import { useEffect, useRef, type MouseEvent } from "react";
import { renderTermBlocks, selectTermBlocks, TERM_BLOCK_IDS, type TermBlockView } from "../site/term-blocks.ts";
import { adjacentSlug, positionOf } from "./model.ts";
import { TermActions } from "./TermActions.tsx";
import type { GraphData } from "./types.ts";

interface Props {
  data: GraphData;
  slug: string;
  onOpen(slug: string): void;
  onClose(): void;
}

const VIEW: TermBlockView = { classPrefix: "panel", idPrefix: "panel", headingLevel: 3 };
/** Everything after the short definition, which sits above the share actions. */
const REST = TERM_BLOCK_IDS.filter((id) => id !== "short");

/** The side panel: the Term's whole entry, with prev/next and close. */
export function TermPanel({ data, slug, onOpen, onClose }: Props) {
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
  const { position, total } = positionOf(data.order, slug);

  // Links to other Terms are real URLs (so they open in a new tab), but a plain click stays in the panel.
  const followTermLinks = (event: MouseEvent) => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = (event.target as Element).closest<HTMLAnchorElement>("a[data-term]");
    if (!link) return;
    event.preventDefault();
    onOpen(link.dataset["term"]!);
  };

  return (
    <aside className="panel" aria-label={ui.panelLabel} ref={root} tabIndex={-1} onClick={followTermLinks}>
      <div className="panel-bar">
        <p className="panel-meta">
          <span className="panel-section">{term.sectionName}</span>
          <span className="panel-position">
            {position} / {total}
          </span>
        </p>
        <div className="panel-actions">
          <button type="button" onClick={() => previous && onOpen(previous)} disabled={!previous} aria-label={ui.previous}>
            ←
          </button>
          <button type="button" onClick={() => next && onOpen(next)} disabled={!next} aria-label={ui.next}>
            →
          </button>
          <button type="button" onClick={onClose} aria-label={ui.close}>
            ×
          </button>
        </div>
      </div>

      <h2 className="panel-name">{term.name}</h2>
      <div dangerouslySetInnerHTML={{ __html: renderTermBlocks(selectTermBlocks(term.blocks, ["short"]), VIEW) }} />
      <TermActions ui={ui} term={term} pageHrefOf={(other) => data.terms[other]?.pageHref ?? term.pageHref} />
      <div dangerouslySetInnerHTML={{ __html: renderTermBlocks(selectTermBlocks(term.blocks, REST), VIEW) }} />
      <a className="panel-full" href={term.pageHref}>
        {ui.readFullEntry}
      </a>
    </aside>
  );
}
