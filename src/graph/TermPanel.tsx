import { useLayoutEffect, useRef } from "react";
import { followTermLinks, panelTint, TermPanelSheet } from "./TermPanelSheet.tsx";
import type { GraphData } from "./types.ts";

interface Props {
  data: GraphData;
  slug: string;
  closing: boolean;
  /** Show the one-time ← → hint. */
  hint: boolean;
  onOpen(slug: string): void;
  onClose(): void;
}

/** The slide-over panel: the whole Term in the copied layout, with its pager. */
export function TermPanel({ data, slug, closing, hint, onOpen, onClose }: Props) {
  const root = useRef<HTMLElement>(null);

  // A new Term starts at the top of the panel.
  useLayoutEffect(() => {
    root.current?.scrollTo({ top: 0 });
  }, [slug]);

  if (!data.terms[slug]) return null;
  return (
    <aside className="panel" data-panel data-closing={closing || undefined} inert={closing} aria-label={data.ui.panelLabel} ref={root} tabIndex={-1} style={panelTint(data, slug)} onClick={followTermLinks(onOpen)}>
      <TermPanelSheet data={data} slug={slug} onOpen={onOpen} onClose={onClose}
        hint={hint && !closing ? data.ui.arrowHint : undefined} />
    </aside>
  );
}
