import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { createLayout, type Layout } from "./layout.ts";
import { connectionId, emphasis, nodeRadius } from "./model.ts";
import type { GraphData } from "./types.ts";

interface Props {
  data: GraphData;
  selected: string | null;
  highlight: ReadonlySet<string> | null;
  /** Section slug → CSS colour; `site.css` applies it only while the explorer is coloured by Section. */
  colours: Readonly<Record<string, string>>;
  onSelect(slug: string): void;
}

const prefersReducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** The animated graph: one labelled node per Term, one line per Connection. */
export function GraphView({ data, selected, highlight, colours, onSelect }: Props) {
  const wrapper = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const nodeEls = useRef(new Map<string, SVGGElement>());
  const connectionEls = useRef(new Map<string, SVGLineElement>());
  const layout = useRef<Layout | null>(null);

  useLayoutEffect(() => {
    const el = wrapper.current;
    if (!el) return;
    const measure = () => setSize({ width: el.clientWidth, height: el.clientHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const ready = size.width > 0 && size.height > 0;

  // Build the layout once the size is known; later size changes only re-centre it.
  useLayoutEffect(() => {
    if (!ready) return;
    const paint = () => {
      const current = layout.current;
      if (!current) return;
      for (const node of current.nodes) nodeEls.current.get(node.slug)?.setAttribute("transform", `translate(${node.x.toFixed(1)} ${node.y.toFixed(1)})`);
      for (const { source, target } of current.connections) {
        const line = connectionEls.current.get(connectionId(source.slug, target.slug));
        line?.setAttribute("x1", source.x.toFixed(1));
        line?.setAttribute("y1", source.y.toFixed(1));
        line?.setAttribute("x2", target.x.toFixed(1));
        line?.setAttribute("y2", target.y.toFixed(1));
      }
    };
    layout.current = createLayout(data.nodes, data.connections, size, { animate: !prefersReducedMotion(), onTick: paint });
    return () => layout.current?.stop();
    // The layout is rebuilt only for new data; resizing goes through `resize` below.
  }, [data, ready]);

  useEffect(() => {
    if (ready) layout.current?.resize(size.width, size.height);
  }, [size.width, size.height, ready]);

  const focus = useMemo(() => highlight ?? (selected ? new Set([selected]) : new Set<string>()), [highlight, selected]);
  const lit = useMemo(() => emphasis(focus, data.connections), [focus, data.connections]);
  // A search with no matches still dims everything, so the graph shows that nothing matched.
  const filtering = highlight !== null || focus.size > 0;

  const onKeyDown = (event: KeyboardEvent, slug: string) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      onSelect(slug);
    }
  };

  return (
    <div className="graph" ref={wrapper}>
      <svg
        role="group"
        aria-label={data.ui.graphLabel}
        aria-description={data.ui.graphHint}
        width={size.width}
        height={size.height}
        viewBox={`0 0 ${size.width || 1} ${size.height || 1}`}
      >
        <g className="connections">
          {data.connections.map(({ source, target }) => {
            const id = connectionId(source, target);
            return (
              <line
                key={id}
                data-connection={id}
                className={lit.connections.has(id) ? "connection is-lit" : "connection"}
                ref={(el) => {
                  if (el) connectionEls.current.set(id, el);
                  else connectionEls.current.delete(id);
                }}
              />
            );
          })}
        </g>
        <g className="nodes">
          {data.nodes.map((node) => {
            const state = focus.has(node.slug) ? "is-focus" : lit.near.has(node.slug) ? "is-near" : filtering ? "is-dim" : "";
            return (
              <g
                key={node.slug}
                className={`node ${state} ${node.slug === selected ? "is-selected" : ""}`}
                data-term={node.slug}
                data-section={node.section}
                style={{ "--node-colour": colours[node.section] } as CSSProperties}
                role="button"
                tabIndex={0}
                aria-label={node.name}
                aria-pressed={node.slug === selected}
                onClick={() => onSelect(node.slug)}
                onKeyDown={(event) => onKeyDown(event, node.slug)}
                ref={(el) => {
                  if (el) nodeEls.current.set(node.slug, el);
                  else nodeEls.current.delete(node.slug);
                }}
              >
                <NodeShape radius={nodeRadius(node.degree)} name={node.name} />
              </g>
            );
          })}
        </g>
      </svg>
    </div>
  );
}

function NodeShape({ radius, name }: { radius: number; name: string }) {
  return (
    <>
      <circle className="node-hit" r={radius + 8} />
      <circle className="node-dot" r={radius} />
      <text className="node-label" y={radius + 13} textAnchor="middle" aria-hidden="true">
        {name}
      </text>
    </>
  );
}
