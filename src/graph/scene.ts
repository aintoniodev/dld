// The Three.js scene behind the 3D graph. It draws a `GraphLayout`; it knows nothing about Terms, the panel or the URL.
// Selection goes out through `onSelect`; what to light up and how to colour comes in through `update`.
// The same scene powers the home graph and the small graph on a Term page.
import {
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  Scene,
  SphereGeometry,
  SRGBColorSpace,
  WebGLRenderer,
} from "three";
import { cameraPosition, clampPolar, FOV, framedDistance, homePose, pickNode, project, type Pose, type Viewport } from "./camera3d.ts";
import type { GraphLayout, Vec3 } from "./layout3d.ts";
import { emphasis } from "./model.ts";

export interface SceneState {
  /** The Term to centre on and mark as open, if any. */
  selected: string | null;
  /** Terms to light up (search matches); null for no filter. An empty set dims everything. */
  highlight: ReadonlySet<string> | null;
  colourBySection: boolean;
}

export interface SceneOptions {
  layout: GraphLayout;
  /** Term slug → name, drawn as the node's label. */
  names: Readonly<Record<string, string>>;
  /** Section slug → CSS colour (usually `var(--section-N)`), used while colouring by Section. */
  colours: Readonly<Record<string, string>>;
  onSelect(slug: string): void;
  /** Turn the whole scene slowly while nothing is going on. Default true; never under reduced motion. */
  autoRotate?: boolean;
}

export interface GraphScene {
  update(state: SceneState): void;
  dispose(): void;
}

type RGB = [number, number, number];

const AUTO_ROTATE_SPEED = 0.07; // radians per second
const IDLE_BEFORE_ROTATING = 2500; // ms after the last touch or selection
const TRAVEL_MS = 800;
const DRAG_THRESHOLD = 4; // px before a press becomes a rotation instead of a click

const easeOutExpo = (t: number) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t));
const mix = (a: RGB, b: RGB, amount: number): RGB => [a[0] + (b[0] - a[0]) * amount, a[1] + (b[1] - a[1]) * amount, a[2] + (b[2] - a[2]) * amount];

/** Parses a computed CSS colour (`rgb()`, `rgba()` or `color(srgb …)`) into 0–1 channels and an alpha. */
function parseColour(css: string): { rgb: RGB; alpha: number } {
  const numbers = css.match(/-?\d*\.?\d+/g)?.map(Number) ?? [0, 0, 0];
  const scale = css.startsWith("color(") ? 1 : 255;
  const [r = 0, g = 0, b = 0, alpha = 1] = numbers;
  return { rgb: [r / scale, g / scale, b / scale], alpha };
}

export function createScene(container: HTMLElement, options: SceneOptions): GraphScene {
  const { layout, names, colours, onSelect } = options;
  const canvas = document.createElement("canvas");
  canvas.className = "graph-canvas";
  // Throws when WebGL is unavailable: the caller falls back to the text list.
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(0x000000, 0);
  container.append(canvas);

  const labelLayer = document.createElement("div");
  labelLayer.className = "graph-labels";
  labelLayer.setAttribute("aria-hidden", "true");
  container.append(labelLayer);

  const probe = document.createElement("span");
  probe.hidden = true;
  container.append(probe);

  const resolve = (css: string): { rgb: RGB; alpha: number } => {
    probe.style.color = "";
    probe.style.color = css;
    return parseColour(getComputedStyle(probe).color);
  };

  // --- scene objects -------------------------------------------------------------------------
  const scene = new Scene();
  const camera = new PerspectiveCamera(FOV, 1, 1, Math.max(layout.extent * 20, 100));
  const sphere = new SphereGeometry(1, 24, 16);
  const nodes = layout.nodes.map((node) => {
    const material = new MeshBasicMaterial();
    const mesh = new Mesh(sphere, material);
    mesh.position.set(...node.position);
    scene.add(mesh);
    const label = document.createElement("span");
    label.className = "graph-label";
    label.textContent = names[node.slug] ?? node.slug;
    labelLayer.append(label);
    return { node, material, mesh, label, width: 0, height: 0 };
  });
  const byLabel = new Map(nodes.map((entry) => [entry.label, entry]));
  const labelSize = new ResizeObserver((entries) => {
    for (const { target, contentRect } of entries) {
      if (!(target instanceof HTMLSpanElement)) continue;
      const entry = byLabel.get(target);
      if (!entry) continue;
      entry.width = contentRect.width;
      entry.height = contentRect.height;
    }
    invalidate();
  });
  for (const { label } of nodes) labelSize.observe(label);
  const bySlug = new Map(nodes.map((entry) => [entry.node.slug, entry]));
  const nodeColours = new Map<string, RGB>(); // each node's colour for its state, before the depth fade

  const positions = new Map(layout.nodes.map((node) => [node.slug, node.position]));
  const edgePoints: number[] = [];
  for (const { source, target } of layout.connections) edgePoints.push(...positions.get(source)!, ...positions.get(target)!);
  const edgeGeometry = new BufferGeometry();
  edgeGeometry.setAttribute("position", new Float32BufferAttribute(edgePoints, 3));
  const edgeColours = new Float32BufferAttribute(new Float32Array(edgePoints.length), 3);
  edgeGeometry.setAttribute("color", edgeColours);
  const edgeMaterial = new LineBasicMaterial({ vertexColors: true, depthWrite: false });
  const edges = new LineSegments(edgeGeometry, edgeMaterial);
  edges.renderOrder = -1; // Draw Connections behind node faces, even where they cross in projection.
  scene.add(edges);

  // --- state ---------------------------------------------------------------------------------
  let state: SceneState = { selected: null, highlight: null, colourBySection: false };
  let viewport: Viewport = { width: 1, height: 1 };
  let pose: Pose = homePose(layout.extent, viewport);
  let travel: { from: Vec3; to: Vec3; start: number } | null = null;
  let hovered: string | null = null;
  let lastTouch = -Infinity;
  let frameId = 0;
  let idleTimer: ReturnType<typeof setTimeout> | undefined;
  let disposed = false;
  let userHasZoomed = false;
  let firstUpdate = true;
  let onScreen = true; // the graph scrolled out of view needs no frames
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const animates = () => !reducedMotion.matches;

  let palette = { neutral: [0.5, 0.5, 0.5] as RGB, accent: [0, 0.4, 0.4] as RGB, background: [1, 1, 1] as RGB, edge: [0.7, 0.7, 0.7] as RGB };
  let sectionRgb = new Map<string, RGB>();

  const refreshPalette = () => {
    const background = resolve("var(--bg)").rgb;
    const edge = resolve("var(--connection)");
    palette = {
      neutral: resolve("var(--muted)").rgb,
      accent: resolve("var(--accent)").rgb,
      background,
      edge: mix(background, edge.rgb, edge.alpha * 0.65),
    };
    sectionRgb = new Map(Object.entries(colours).map(([section, css]) => [section, resolve(css).rgb]));
    applyColours();
    invalidate();
  };

  const setColour = (target: Color, [r, g, b]: RGB) => target.setRGB(r, g, b, SRGBColorSpace);

  function applyColours() {
    const primary = hovered ?? state.selected;
    const primarySet = new Set(primary ? [primary] : []);
    const focus = state.highlight ?? primarySet;
    const lit = emphasis(primarySet, layout.connections);
    const filtering = state.highlight !== null || primary !== null;
    for (const { node, mesh, label } of nodes) {
      const base = state.colourBySection ? (sectionRgb.get(node.section) ?? palette.neutral) : palette.neutral;
      const isFocus = focus.has(node.slug) || node.slug === primary;
      const isNear = state.highlight === null && lit.near.has(node.slug);
      let colour = base;
      if (isFocus && !state.colourBySection) colour = palette.accent;
      else if (isNear && !state.colourBySection) colour = mix(palette.neutral, palette.accent, 0.25);
      else if (filtering && !isFocus && !isNear) colour = mix(base, palette.background, 0.78);
      nodeColours.set(node.slug, colour);
      const selected = node.slug === state.selected;
      mesh.scale.setScalar(node.radius * (selected ? 1.35 : isFocus ? 1.2 : 1));
      label.classList.toggle("is-selected", selected);
      label.classList.toggle("is-hovered", node.slug === hovered);
      label.classList.toggle("is-focus", isFocus);
      label.classList.toggle("is-dim", filtering && !isFocus && !isNear);
    }
    for (let index = 0; index < layout.connections.length; index++) {
      const { source, target } = layout.connections[index]!;
      const isLit = lit.connections.has(`${source}--${target}`);
      const colour = isLit ? mix(palette.edge, palette.accent, 0.55) : filtering ? mix(palette.edge, palette.background, 0.55) : palette.edge;
      for (const vertex of [index * 2, index * 2 + 1]) edgeColours.setXYZ(vertex, ...colour);
    }
    edgeColours.needsUpdate = true;
  }

  // --- drawing -------------------------------------------------------------------------------
  function labelPriority({ node }: (typeof nodes)[number]) {
    if (node.slug === hovered) return 4;
    if (node.slug === state.selected) return 3;
    if (state.highlight?.has(node.slug)) return 2;
    return 1;
  }

  /** Keep the strongest label when two would collide; all nodes remain selectable. */
  function drawLabels() {
    const placed: { left: number; right: number; top: number; bottom: number }[] = [];
    const ordered = [...nodes].sort((a, b) => labelPriority(b) - labelPriority(a) || b.node.radius - a.node.radius);
    for (const { node, mesh, material, label, width, height } of ordered) {
      const screen = project(node.position, pose, viewport);
      if (!screen) {
        label.style.opacity = "0";
        continue;
      }
      const far = Math.max(0, Math.min(1, (screen.depth - pose.distance + layout.extent) / (2 * layout.extent)));
      const focus = label.classList.contains("is-focus");
      setColour(material.color, mix(nodeColours.get(node.slug) ?? palette.neutral, palette.background, far * (focus ? 0.12 : 0.45)));
      const top = screen.y + mesh.scale.x * screen.scale + 5;
      const left = screen.x - width / 2;
      const right = left + width;
      const bottom = top + height;
      const clear = !label.classList.contains("is-dim") && left >= 0 && right <= viewport.width && top >= 0 && bottom <= viewport.height &&
        !placed.some((box) => left < box.right + 5 && right + 5 > box.left && top < box.bottom + 3 && bottom + 3 > box.top);
      label.style.opacity = clear ? (focus ? "1" : "0.88") : "0";
      if (clear) placed.push({ left, right, top, bottom });
      label.style.transform = `translate(${screen.x.toFixed(1)}px, ${top.toFixed(1)}px) translateX(-50%)`;
    }
  }

  function frame(now: number) {
    frameId = 0;
    if (disposed) return;
    if (travel) {
      const progress = Math.min(1, (now - travel.start) / TRAVEL_MS);
      const eased = easeOutExpo(progress);
      pose = { ...pose, target: [0, 1, 2].map((axis) => travel!.from[axis]! + (travel!.to[axis]! - travel!.from[axis]!) * eased) as unknown as Vec3 };
      if (progress >= 1) travel = null;
    }
    const spinnable = (options.autoRotate ?? true) && animates() && !pressed && !state.selected && !state.highlight;
    const rotating = spinnable && now - lastTouch > IDLE_BEFORE_ROTATING;
    if (rotating) pose = { ...pose, azimuth: pose.azimuth + AUTO_ROTATE_SPEED * Math.min(0.1, (now - lastFrame) / 1000) };
    lastFrame = now;

    const [x, y, z] = cameraPosition(pose);
    camera.position.set(x, y, z);
    camera.lookAt(...pose.target);
    drawLabels();
    renderer.render(scene, camera);
    // Keep drawing while something moves (or is about to start rotating); otherwise rest until the next change.
    if (!onScreen) return;
    if (travel || rotating) frameId = requestAnimationFrame(frame);
    else if (spinnable) idleTimer = setTimeout(invalidate, Math.max(0, IDLE_BEFORE_ROTATING - (now - lastTouch)));
  }
  let lastFrame = performance.now();

  function invalidate() {
    clearTimeout(idleTimer);
    if (disposed || frameId) return;
    lastFrame = performance.now();
    frameId = requestAnimationFrame(frame);
  }

  // --- size ----------------------------------------------------------------------------------
  const resize = () => {
    const width = container.clientWidth;
    const height = container.clientHeight;
    if (width === 0 || height === 0) return;
    viewport = { width, height };
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    if (!userHasZoomed) pose = { ...pose, distance: framedDistance(layout.extent, viewport) };
    invalidate();
  };
  const observer = new ResizeObserver(resize);
  observer.observe(container);
  const visibility = new IntersectionObserver((entries) => {
    onScreen = entries.at(-1)?.isIntersecting ?? true;
    if (onScreen) invalidate();
  });
  visibility.observe(container);

  // --- pointer: drag rotates, a click without a drag selects ---------------------------------
  let pressed: { id: number; x: number; y: number; dragged: boolean } | null = null;
  const local = (event: PointerEvent) => {
    const box = canvas.getBoundingClientRect();
    return { x: event.clientX - box.left, y: event.clientY - box.top };
  };

  canvas.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    pressed = { id: event.pointerId, x: event.clientX, y: event.clientY, dragged: false };
    canvas.setPointerCapture(event.pointerId);
    lastTouch = performance.now();
    invalidate();
  });
  canvas.addEventListener("pointermove", (event) => {
    if (pressed && event.pointerId === pressed.id) {
      const dx = event.clientX - pressed.x;
      const dy = event.clientY - pressed.y;
      if (!pressed.dragged && Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
      pressed.dragged = true;
      pressed.x = event.clientX;
      pressed.y = event.clientY;
      pose = { ...pose, azimuth: pose.azimuth - dx * 0.006, polar: clampPolar(pose.polar - dy * 0.006) };
      lastTouch = performance.now();
      canvas.style.cursor = "grabbing";
      invalidate();
      return;
    }
    const at = local(event);
    const over = pickNode(layout.nodes, pose, viewport, at.x, at.y);
    if (over !== hovered) {
      hovered = over;
      applyColours();
      canvas.style.cursor = over ? "pointer" : "grab";
      invalidate();
    }
  });
  const release = (event: PointerEvent) => {
    if (!pressed || event.pointerId !== pressed.id) return;
    const wasDrag = pressed.dragged;
    pressed = null;
    canvas.style.cursor = hovered ? "pointer" : "grab";
    if (event.type === "pointerup" && !wasDrag) {
      const at = local(event);
      const slug = pickNode(layout.nodes, pose, viewport, at.x, at.y);
      if (slug) onSelect(slug);
    }
    lastTouch = performance.now();
    invalidate();
  };
  canvas.addEventListener("pointerup", release);
  canvas.addEventListener("pointercancel", release);
  canvas.addEventListener("pointerleave", () => {
    if (!hovered) return;
    hovered = null;
    applyColours();
    invalidate();
  });
  // Ctrl + wheel (and a trackpad pinch) zooms. A plain wheel still scrolls the page past the graph.
  canvas.addEventListener(
    "wheel",
    (event) => {
      if (!event.ctrlKey) return;
      event.preventDefault();
      userHasZoomed = true;
      const home = framedDistance(layout.extent, viewport);
      pose = { ...pose, distance: Math.min(home * 1.6, Math.max(home * 0.25, pose.distance * Math.exp(event.deltaY * 0.01))) };
      invalidate();
    },
    { passive: false },
  );
  canvas.style.cursor = "grab";

  // --- theme: the palette is read from CSS, so follow the page's theme -----------------------
  const themeObserver = new MutationObserver(refreshPalette);
  themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  const scheme = matchMedia("(prefers-color-scheme: dark)");
  scheme.addEventListener("change", refreshPalette);
  reducedMotion.addEventListener("change", invalidate);

  refreshPalette();
  resize();

  return {
    update(next) {
      const selectionChanged = next.selected !== state.selected;
      state = next;
      applyColours();
      if (selectionChanged) {
        lastTouch = performance.now();
        const to: Vec3 = (next.selected && positions.get(next.selected)) || [0, 0, 0];
        if (!animates()) {
          // No camera animation under reduced motion: the node is marked, the view stays where the reader left it.
        } else if (!firstUpdate) {
          travel = { from: pose.target, to, start: performance.now() };
        } else {
          pose = { ...pose, target: to }; // a deep link opens already centred
        }
      }
      firstUpdate = false;
      invalidate();
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(idleTimer);
      labelSize.disconnect();
      observer.disconnect();
      visibility.disconnect();
      themeObserver.disconnect();
      scheme.removeEventListener("change", refreshPalette);
      reducedMotion.removeEventListener("change", invalidate);
      sphere.dispose();
      edgeGeometry.dispose();
      edgeMaterial.dispose();
      for (const { material } of bySlug.values()) material.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
      labelLayer.remove();
      probe.remove();
    },
  };
}
