import { useEffect, useRef, type MouseEvent } from "react";
import { adjacentSlug, positionOf } from "./model.ts";
import { TermActions } from "./TermActions.tsx";
import type { GraphData } from "./types.ts";

interface Props {
  data: GraphData;
  slug: string;
  onOpen(slug: string): void;
  onClose(): void;
}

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
          <span className="panel-section">{term.sectionTitle}</span>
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
      <p className="panel-short">{term.short}</p>
      <TermActions ui={ui} term={term} />
      <div className="panel-definition" dangerouslySetInnerHTML={{ __html: term.definitionHtml }} />

      <section>
        <h3>{ui.intuition}</h3>
        <div dangerouslySetInnerHTML={{ __html: term.intuitionHtml }} />
      </section>

      {term.formulaHtml && <div className="panel-formula" dangerouslySetInnerHTML={{ __html: term.formulaHtml }} />}

      <section>
        <h3>{ui.heardInTheWild}</h3>
        <div className="panel-dialogue" dangerouslySetInnerHTML={{ __html: term.heardHtml }} />
      </section>

      {term.avoidHtml && (
        <section className="panel-avoid">
          <h3>{ui.avoid}</h3>
          <div dangerouslySetInnerHTML={{ __html: term.avoidHtml }} />
        </section>
      )}

      {term.connectsTo.length > 0 && (
        <nav aria-labelledby="panel-connects">
          <h3 id="panel-connects">{ui.connectsTo}</h3>
          <ul className="panel-chips">
            {term.connectsTo.map((other) => (
              <li key={other.slug}>
                <a href={other.href} data-term={other.slug}>
                  {other.name}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      )}

      {term.papers.length > 0 && (
        <section>
          <h3>{ui.papers}</h3>
          <ul className="panel-papers">
            {term.papers.map((paper) => (
              <li key={paper.slug}>
                <a href={paper.href}>
                  {paper.title} ({paper.year})
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
    </aside>
  );
}
