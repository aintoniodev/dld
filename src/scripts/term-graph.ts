// The small graph on a Term page. The page is complete without it, so it waits: the page has to finish loading
// and the browser to go idle before the graph code (React, Three.js and the data) is requested at all.
const section = document.querySelector<HTMLElement>("[data-term-graph]");

if (section) {
  const start = () => {
    void import("../graph/term-graph-mount.tsx").then(({ mountTermGraph }) => mountTermGraph(section));
  };
  const whenIdle = () => (typeof requestIdleCallback === "function" ? requestIdleCallback(start, { timeout: 2000 }) : setTimeout(start, 200));
  if (document.readyState === "complete") whenIdle();
  else window.addEventListener("load", whenIdle, { once: true });
}
