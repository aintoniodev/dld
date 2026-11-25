# The graph is 3D, rendered with Three.js

The explorer's graph moves from a 2D SVG with a d3-force layout to a 3D WebGL scene with Three.js, matching The AI Coding Dictionary (ADR 0005). We accept a much larger client bundle, a WebGL requirement, and a rewrite of the graph component and its e2e tests. Keyboard users don't tab between nodes; they use search, the ← → pager and Esc. With prefers-reduced-motion the scene doesn't auto-rotate or tween, but dragging still rotates it. The text list of Terms below the graph, and the Term pages, are the no-JS and no-WebGL fallback.

## Considered Options

- **Keep the 2D SVG and restyle it**: lighter and already tested, but noticeably further from the design we are cloning.
- **A 2D fallback when reduced motion is set**: rejected; two renderers to maintain.
