// The Three.js scene behind the 3D graph. It draws a `GraphLayout`; it knows nothing about Terms, the panel or the URL.
// Selection goes out through `onSelect`; what to light up and how to colour comes in through `update`.
// The same scene powers the home graph and the small graph on a Term page.
import {
  BufferGeometry,
  Float32BufferAttribute,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
  WebGLRenderer,
  DoubleSide,
} from "three";
import { LineMaterial } from "three/examples/jsm/lines/LineMaterial.js";
import { LineSegments2 } from "three/examples/jsm/lines/LineSegments2.js";
import { LineSegmentsGeometry } from "three/examples/jsm/lines/LineSegmentsGeometry.js";
import {
  cameraPosition,
  CAMERA_NEAR,
  clampPolar,
  clampZoomDistance,
  doubleTapDistance,
  focusDistance,
  FOV,
  framedDistance,
  homePose,
  LABEL_MIN_DIAMETER_PX,
  pickNearestNode,
  pickNode,
  pinchDistance,
  project,
  projectedDiameter,
  type Pose,
  type Viewport,
} from "./camera3d.ts";
import { browserAdaptiveSettings, sharpPixelRatio, type AdaptiveSettings } from "./adaptive.ts";
import type { GraphLayout, Vec3 } from "./layout3d.ts";
import { mostConnected, placeLabels, type LabelItem, type LabelSide } from "./labels.ts";
import { emphasis, connectionId } from "./model.ts";
import {
  CAMERA_OMEGA,
  COAST_TAU,
  damp,
  HOVER_TAU,
  isSpringSettled,
  PULSE_TAU,
  SCALE_OMEGA,
  stepCriticallyDampedSpring,
  type Spring,
  ZOOM_OMEGA,
} from "./motion.ts";

export interface SceneState {
  /** The Term to centre on and mark as open, if any. */
  selected: string | null;
  /** Terms to light up (search matches); null for no filter. An empty set dims everything. */
  highlight: ReadonlySet<string> | null;
  colourBySection: boolean;
  /** Pixels of the graph's right side hidden under the Term panel; the open Term is centred in the rest. */
  coveredRight?: number;
}

export interface SceneOptions {
  layout: GraphLayout;
  /** Term slug → name, drawn as the node's label. */
  names: Readonly<Record<string, string>>;
  /** Section slug → CSS colour (usually `var(--section-N)`), used while colouring by Section. */
  colours: Readonly<Record<string, string>>;
  onSelect(slug: string): void;
  /** The reader clicked empty space with a mouse. */
  onClear?(): void;
  /** Turn the whole scene slowly while nothing is going on. Default true; never under reduced motion. */
  autoRotate?: boolean;
  /** Rendering limits for a constrained device/connection; read from the browser when absent. */
  adaptive?: AdaptiveSettings;
}

export interface GraphScene {
  update(state: SceneState): void;
  /** Zooms in (`factor` above 1) or out, within the same limits as every other zoom. */
  zoomBy(factor: number): void;
  /** Back to the opening view: the whole graph, or the open Term and its neighbours. */
  resetView(): void;
  dispose(): void;
}

type RGB = [number, number, number];

const AUTO_ROTATE_SPEED = 0.07; // radians per second
const IDLE_BEFORE_ROTATING = 2500; // ms after the last touch or selection
const DRAG_THRESHOLD = 4; // px before a press becomes a rotation instead of a click
const LIT_LINE_WIDTH = 2.25; // px, the Connections of the Term in focus
const RING_SCALE = 3.35; // ring plane size relative to the node's radius

const mix = (a: RGB, b: RGB, amount: number): RGB => [a[0] + (b[0] - a[0]) * amount, a[1] + (b[1] - a[1]) * amount, a[2] + (b[2] - a[2]) * amount];
const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

/** An sRGB channel as linear light: Three.js's line materials convert back on output (our node shader writes sRGB as is). */
const toLinear = (channel: number) => (channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4);

/** Parses a computed CSS colour (`rgb()`, `rgba()` or `color(srgb …)`) into 0–1 channels and an alpha. */
function parseColour(css: string): { rgb: RGB; alpha: number } {
  const numbers = css.match(/-?\d*\.?\d+/g)?.map(Number) ?? [0, 0, 0];
  const scale = css.startsWith("color(") ? 1 : 255;
  const [r = 0, g = 0, b = 0, alpha = 1] = numbers;
  return { rgb: [r / scale, g / scale, b / scale], alpha };
}

const NODE_VERTEX = `
varying vec3 vNormal;
varying vec3 vView;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vNormal = normalize(normalMatrix * normal);
  vView = normalize(-mv.xyz);
  gl_Position = projectionMatrix * mv;
}
`;

const NODE_FRAGMENT = `
uniform vec3 uColor;
uniform vec3 uBg;
uniform vec3 uAccent;
uniform float uGlow;
uniform float uNear;
uniform float uDim;
uniform float uFar;
uniform float uSoft;
uniform float uPulse;
varying vec3 vNormal;
varying vec3 vView;

void main() {
  vec3 N = normalize(vNormal);
  vec3 V = normalize(vView);
  float ndv = clamp(dot(N, V), 0.0, 1.0);
  vec3 L = normalize(vec3(-0.42, 0.72, 0.55));
  float diff = clamp(dot(N, L), 0.0, 1.0);
  float rim = pow(1.0 - ndv, 2.8);
  float spec = pow(max(dot(reflect(-L, N), V), 0.0), mix(26.0, 52.0, clamp(uGlow, 0.0, 1.0)));

  // A soft (depth-of-field) node keeps less specular and flatter shading, never a hard highlight.
  float soft = clamp(uSoft, 0.0, 1.0);
  float shade = mix(0.56 + 0.58 * diff, 0.88, soft * 0.7);
  vec3 col = uColor * shade;

  // Aerial perspective: far layers lose contrast and drift to the background colour.
  float bgMix = clamp(uDim * 0.8 + uFar * 0.36 * (1.0 - 0.55 * uGlow), 0.0, 0.88);
  col = mix(col, uBg, bgMix);
  col = mix(col, uAccent, clamp(uGlow * 0.5 + uNear * 0.16, 0.0, 0.72));

  col += uColor * rim * (0.48 + 0.42 * uGlow);
  col += vec3(1.0) * spec * (0.42 + 0.42 * uGlow) * (1.0 - 0.88 * soft);
  col += uAccent * uGlow * 0.16 * (1.0 - rim) + uAccent * uPulse * 0.16;
  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;

const RING_VERTEX = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const RING_FRAGMENT = `
uniform vec3 uColor;
uniform float uOpacity;
uniform float uPulse;
varying vec2 vUv;
void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float d = length(p);
  // A crisp orbit just outside the sphere plus a thin echo and a soft halo.
  float ring = smoothstep(0.70, 0.735, d) * smoothstep(0.815, 0.775, d);
  float echo = smoothstep(0.875, 0.90, d) * smoothstep(0.945, 0.92, d) * 0.42;
  float halo = pow(smoothstep(1.0, 0.62, d), 2.4) * (0.22 + 0.25 * uPulse);
  float alpha = clamp((ring + echo + halo) * uOpacity, 0.0, 1.0);
  if (alpha < 0.002) discard;
  gl_FragColor = vec4(uColor, alpha);
}
`;

export function createScene(container: HTMLElement, options: SceneOptions): GraphScene {
  const { layout, names, colours, onSelect } = options;
  const canvas = document.createElement("canvas");
  canvas.className = "graph-canvas";
  // Throws when WebGL is unavailable: the caller falls back to the text list.
  const adaptive = options.adaptive ?? browserAdaptiveSettings();
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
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
  const camera = new PerspectiveCamera(FOV, 1, CAMERA_NEAR, Math.max(layout.extent * 20, 100));
  const sphere = new SphereGeometry(1, 32, 22);
  const ringPlane = new PlaneGeometry(1, 1);
  const nodes = layout.nodes.map((node) => {
    const material = new ShaderMaterial({
      uniforms: {
        uColor: { value: new Vector3() },
        uBg: { value: new Vector3() },
        uAccent: { value: new Vector3() },
        uGlow: { value: 0 },
        uNear: { value: 0 },
        uDim: { value: 0 },
        uFar: { value: 0 },
        uSoft: { value: 0 },
        uPulse: { value: 0 },
      },
      vertexShader: NODE_VERTEX,
      fragmentShader: NODE_FRAGMENT,
    });
    const mesh = new Mesh(sphere, material);
    mesh.position.set(...node.position);
    mesh.scale.setScalar(node.radius);
    scene.add(mesh);

    const ringMaterial = new ShaderMaterial({
      uniforms: {
        uColor: { value: new Vector3() },
        uOpacity: { value: 0 },
        uPulse: { value: 0 },
      },
      vertexShader: RING_VERTEX,
      fragmentShader: RING_FRAGMENT,
      transparent: true,
      depthWrite: false,
      depthTest: true,
      side: DoubleSide,
    });
    const ring = new Mesh(ringPlane, ringMaterial);
    ring.position.copy(mesh.position);
    ring.renderOrder = 2;
    ring.visible = false;
    scene.add(ring);

    const label = document.createElement("span");
    label.className = "graph-label";
    label.textContent = names[node.slug] ?? node.slug;
    labelLayer.append(label);
    return {
      node,
      material,
      mesh,
      ring,
      ringMaterial,
      label,
      width: 0,
      height: 0,
      /** Where the name was last drawn. */
      side: undefined as LabelSide | undefined,
      // Current animated values and their targets, updated by `applyColours` and stepped each frame.
      base: [0.5, 0.5, 0.5] as RGB,
      glow: 0,
      near: 0,
      dim: 0,
      selectedMix: 0,
      ringStrength: 0,
      pulse: 0,
      scale: { value: node.radius, velocity: 0 } as Spring,
      targetGlow: 0,
      targetNear: 0,
      targetDim: 0,
      targetSelected: 0,
      targetRing: 0,
      targetScale: node.radius,
      far: 0,
    };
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

  const positions = new Map(layout.nodes.map((node) => [node.slug, node.position]));
  const edgePoints: number[] = [];
  const edgeMids: Vec3[] = [];
  /** How visible each Connection is at rest: short ones show a Section's structure, long ones would only bury it. */
  const edgeRest: number[] = [];
  for (const { source, target } of layout.connections) {
    const from = positions.get(source)!;
    const to = positions.get(target)!;
    edgePoints.push(...from, ...to);
    const span = Math.hypot(from[0] - to[0], from[1] - to[1], from[2] - to[2]) / (2 * layout.extent || 1);
    edgeRest.push(0.28 + 0.34 * (1 - clamp01(span * 1.8)));
    edgeMids.push([(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2]);
  }
  const edgeGeometry = new BufferGeometry();
  edgeGeometry.setAttribute("position", new Float32BufferAttribute(edgePoints, 3));
  const edgeColours = new Float32BufferAttribute(new Float32Array(edgePoints.length), 3);
  edgeGeometry.setAttribute("color", edgeColours);
  const edgeMaterial = new LineBasicMaterial({ vertexColors: true, depthWrite: false });
  const edges = new LineSegments(edgeGeometry, edgeMaterial);
  edges.renderOrder = -1; // Draw Connections behind node faces, even where they cross in projection.
  scene.add(edges);

  // The lit Connections again, as lines with a real width (WebGL's own are 1px). Rebuilt when what is lit changes.
  const litMaterial = new LineMaterial({ vertexColors: true, linewidth: LIT_LINE_WIDTH, depthTest: false, depthWrite: false });
  const litEdges = new LineSegments2(new LineSegmentsGeometry(), litMaterial);
  litEdges.renderOrder = -0.5;
  litEdges.frustumCulled = false;
  litEdges.visible = false;
  scene.add(litEdges);
  let litIndices: number[] = [];

  const edgeLit = new Float32Array(layout.connections.length);
  const edgeDim = new Float32Array(layout.connections.length);
  const edgeTargetLit = new Float32Array(layout.connections.length);
  const edgeTargetDim = new Float32Array(layout.connections.length);

  // --- state ---------------------------------------------------------------------------------
  let state: SceneState = { selected: null, highlight: null, colourBySection: false };
  let viewport: Viewport = { width: 1, height: 1 };
  let pose: Pose = homePose(layout.extent, viewport);
  let cameraGoal: Vec3 = [0, 0, 0];
  const cameraVelocity: [number, number, number] = [0, 0, 0];
  let hovered: string | null = null;
  let lastTouch = -Infinity;
  let frameId = 0;
  let idleTimer: ReturnType<typeof setTimeout> | undefined;
  let disposed = false;
  let userHasZoomed = false;
  // Zoom and the panel's offset glide to their goals; `coast` is the turn left over when a drag is let go.
  let distanceGoal = pose.distance;
  let distanceVelocity = 0;
  let covered: Spring = { value: 0, velocity: 0 };
  let coast: { azimuth: number; polar: number } | null = null;
  let dragSpeed = { azimuth: 0, polar: 0, time: 0 };
  let firstUpdate = true;
  let firstFrame = true;
  let onScreen = true; // the graph scrolled out of view needs no frames
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const animates = () => !reducedMotion.matches;

  let palette = { neutral: [0.5, 0.5, 0.5] as RGB, accent: [0, 0.4, 0.4] as RGB, background: [1, 1, 1] as RGB, edge: [0.7, 0.7, 0.7] as RGB };
  let sectionRgb = new Map<string, RGB>();

  const refreshPalette = () => {
    const background = resolve("var(--bg)").rgb;
    const neutral = resolve("var(--muted)").rgb;
    palette = {
      neutral,
      accent: resolve("var(--accent)").rgb,
      background,
      edge: neutral, // `edgeRest` sets how much of it shows, alike in every theme
    };
    sectionRgb = new Map(Object.entries(colours).map(([section, css]) => [section, resolve(css).rgb]));
    applyColours();
    invalidate();
  };

  /** Sets up the targets for the current selection, search highlight, colour mode and hovered node. */
  function applyColours() {
    const primary = hovered ?? state.selected;
    const primarySet = primary ? new Set([primary]) : new Set<string>();
    const focus = state.highlight ?? primarySet;
    const lit = emphasis(focus, layout.connections);
    const filtering = state.highlight !== null || primary !== null;
    for (const entry of nodes) {
      const { node } = entry;
      entry.base = state.colourBySection ? (sectionRgb.get(node.section) ?? palette.neutral) : palette.neutral;
      const isPrimary = node.slug === primary;
      const isFocus = focus.has(node.slug) || isPrimary;
      const isNear = !isFocus && lit.near.has(node.slug);
      const isSelected = node.slug === state.selected;
      const dim = filtering && !isFocus && !isNear;
      entry.targetGlow = isPrimary ? 1 : isFocus ? 0.68 : 0;
      entry.targetNear = isNear ? 1 : 0;
      entry.targetDim = dim ? 1 : 0;
      entry.targetSelected = isSelected ? 1 : 0;
      entry.targetRing = Math.max(
        isPrimary ? 1 : 0,
        isSelected ? 0.8 : 0,
        state.highlight?.has(node.slug) && !isPrimary ? 0.62 : 0,
        primary && isNear ? 0.24 : 0,
      );
      // While something is in focus, the dimmed Terms are drawn first and never hide what is lit.
      const behind = dim && (state.selected !== null || state.highlight !== null);
      entry.mesh.renderOrder = behind ? -0.75 : 0;
      entry.material.depthWrite = !behind;
      const factor = isSelected ? 1.34 : isPrimary ? 1.22 : isFocus ? 1.15 : isNear ? 1.06 : dim ? 0.72 : 1;
      entry.targetScale = node.radius * factor;
      // Classes are toggled immediately (the label styling is synchronous); the visible opacity follows the animation.
      entry.label.classList.toggle("is-selected", isSelected);
      entry.label.classList.toggle("is-hovered", node.slug === hovered);
      entry.label.classList.toggle("is-focus", isFocus);
      entry.label.classList.toggle("is-near", isNear);
      entry.label.classList.toggle("is-dim", dim);
    }
    for (let index = 0; index < layout.connections.length; index++) {
      const { source, target } = layout.connections[index]!;
      const isLit = lit.connections.has(connectionId(source, target));
      edgeTargetLit[index] = isLit ? 1 : 0;
      edgeTargetDim[index] = filtering && !isLit ? 1 : 0;
    }
    rebuildLitEdges();
  }

  /** Gives the wide lines the Connections that are lit now. */
  function rebuildLitEdges() {
    const next = [...edgeTargetLit.keys()].filter((index) => edgeTargetLit[index] === 1);
    if (next.length === litIndices.length && next.every((index, i) => index === litIndices[i])) return;
    litIndices = next;
    litEdges.visible = next.length > 0;
    litEdges.geometry.dispose();
    if (next.length === 0) return;
    const geometry = new LineSegmentsGeometry();
    geometry.setPositions(next.flatMap((index) => edgePoints.slice(index * 6, index * 6 + 6)));
    geometry.setColors(new Float32Array(next.length * 6));
    litEdges.geometry = geometry;
  }

  /** Where the camera should rest: the whole graph, or the open Term with its neighbours in view. */
  function restingDistance(): number {
    const home = framedDistance(layout.extent, viewport);
    const at = state.selected && animates() ? positions.get(state.selected) : undefined;
    if (!at) return home;
    let reach = 0;
    for (const { source, target } of layout.connections) {
      const other = source === state.selected ? target : target === state.selected ? source : undefined;
      const to = other && positions.get(other);
      if (to) reach = Math.max(reach, Math.hypot(to[0] - at[0], to[1] - at[1], to[2] - at[2]));
    }
    return focusDistance(reach, { ...viewport, coveredRight: state.coveredRight ?? 0 }, home);
  }

  /** Sets the distance at once, for a gesture that tracks the fingers. */
  const setDistance = (distance: number) => {
    pose = { ...pose, distance };
    distanceGoal = distance;
    distanceVelocity = 0;
  };

  // --- animation and drawing -----------------------------------------------------------------
  function farAmount(depth: number): number {
    return clamp01((depth - (pose.distance - layout.extent)) / (2 * layout.extent));
  }

  /** Advances every animated property toward its target by `dt` seconds. Returns true while something still moves. */
  function animate(dt: number): boolean {
    const snap = firstFrame || !animates();
    let active = false;

    for (const entry of nodes) {
      if (snap) {
        entry.glow = entry.targetGlow;
        entry.near = entry.targetNear;
        entry.dim = entry.targetDim;
        entry.selectedMix = entry.targetSelected;
        entry.ringStrength = entry.targetRing;
        entry.pulse = 0;
        entry.scale = { value: entry.targetScale, velocity: 0 };
        continue;
      }
      entry.glow = damp(entry.glow, entry.targetGlow, HOVER_TAU, dt);
      entry.near = damp(entry.near, entry.targetNear, HOVER_TAU, dt);
      entry.dim = damp(entry.dim, entry.targetDim, HOVER_TAU, dt);
      entry.selectedMix = damp(entry.selectedMix, entry.targetSelected, HOVER_TAU, dt);
      entry.ringStrength = damp(entry.ringStrength, entry.targetRing, 0.12, dt);
      entry.pulse *= Math.exp(-dt / PULSE_TAU);
      entry.scale = stepCriticallyDampedSpring(entry.scale, entry.targetScale, SCALE_OMEGA, dt);
      if (
        Math.abs(entry.glow - entry.targetGlow) > 0.001 ||
        Math.abs(entry.near - entry.targetNear) > 0.001 ||
        Math.abs(entry.dim - entry.targetDim) > 0.001 ||
        Math.abs(entry.selectedMix - entry.targetSelected) > 0.001 ||
        Math.abs(entry.ringStrength - entry.targetRing) > 0.002 ||
        entry.pulse > 0.003 ||
        !isSpringSettled(entry.scale, entry.targetScale)
      ) {
        active = true;
      }
    }

    for (let index = 0; index < layout.connections.length; index++) {
      if (snap) {
        edgeLit[index] = edgeTargetLit[index]!;
        edgeDim[index] = edgeTargetDim[index]!;
        continue;
      }
      edgeLit[index] = damp(edgeLit[index]!, edgeTargetLit[index]!, HOVER_TAU, dt);
      edgeDim[index] = damp(edgeDim[index]!, edgeTargetDim[index]!, HOVER_TAU, dt);
      if (Math.abs(edgeLit[index]! - edgeTargetLit[index]!) > 0.001 || Math.abs(edgeDim[index]! - edgeTargetDim[index]!) > 0.001) {
        active = true;
      }
    }

    // Camera target: an exact critically damped spring, never overshooting the selected Term.
    if (snap) {
      pose = { ...pose, target: [...cameraGoal] as Vec3 };
      cameraVelocity[0] = cameraVelocity[1] = cameraVelocity[2] = 0;
      setDistance(distanceGoal);
      // Without motion the view stays where the reader left it, so the panel does not push it aside either.
      covered = { value: animates() ? (state.coveredRight ?? 0) : 0, velocity: 0 };
      coast = null;
    } else {
      const nextTarget: [number, number, number] = [pose.target[0], pose.target[1], pose.target[2]];
      for (let axis = 0; axis < 3; axis++) {
        const goal = cameraGoal[axis]!;
        const next = stepCriticallyDampedSpring(
          { value: nextTarget[axis]!, velocity: cameraVelocity[axis]! },
          goal,
          CAMERA_OMEGA,
          dt,
        );
        nextTarget[axis] = next.value;
        cameraVelocity[axis] = next.velocity;
        if (Math.abs(next.value - goal) > 0.0005 || Math.abs(next.velocity) > 0.005) active = true;
      }
      const zoom = stepCriticallyDampedSpring({ value: pose.distance, velocity: distanceVelocity }, distanceGoal, ZOOM_OMEGA, dt);
      distanceVelocity = zoom.velocity;
      const coveredGoal = state.coveredRight ?? 0;
      covered = stepCriticallyDampedSpring(covered, coveredGoal, ZOOM_OMEGA, dt);
      if (!isSpringSettled(zoom, distanceGoal, 0.01) || !isSpringSettled(covered, coveredGoal, 0.05)) active = true;
      pose = { ...pose, target: nextTarget, distance: zoom.value };
      if (coast) {
        const { azimuth, polar } = coast;
        pose = { ...pose, azimuth: pose.azimuth + azimuth * dt, polar: clampPolar(pose.polar + polar * dt) };
        const left = Math.exp(-dt / COAST_TAU);
        coast = Math.hypot(azimuth, polar) * left > 0.01 ? { azimuth: azimuth * left, polar: polar * left } : null;
        active = true;
      }
    }
    viewport = { ...viewport, coveredRight: covered.value };

    firstFrame = false;
    return active;
  }

  /** Pushes the animated values into the shader uniforms, node scales, rings and edge colours. */
  function updateVisuals() {
    const accent = palette.accent;
    const background = palette.background;
    for (const entry of nodes) {
      const { node, material, mesh, ring, ringMaterial } = entry;
      const far = entry.far;
      const glowColor = entry.glow * (state.colourBySection ? 0.16 : 1);
      const nearColor = entry.near * (state.colourBySection ? 0.15 : 1);
      const uniforms = material.uniforms;
      uniforms.uColor!.value.set(...entry.base);
      uniforms.uBg!.value.set(...background);
      uniforms.uAccent!.value.set(...accent);
      uniforms.uGlow!.value = glowColor;
      uniforms.uNear!.value = nearColor;
      uniforms.uDim!.value = entry.dim;
      uniforms.uFar!.value = far;
      uniforms.uSoft!.value = clamp01(entry.dim * 0.9 + far * 0.5 * (1 - entry.glow) + 0.12 * (1 - entry.glow) * (1 - entry.near));
      uniforms.uPulse!.value = entry.pulse;

      const radius = entry.scale.value + node.radius * 0.05 * entry.pulse;
      mesh.scale.setScalar(radius);

      const ringOpacity = clamp01(entry.ringStrength + entry.pulse * 0.25);
      ring.visible = ringOpacity > 0.002;
      if (ring.visible) {
        ring.position.copy(mesh.position);
        ring.quaternion.copy(camera.quaternion);
        ring.scale.setScalar(radius * RING_SCALE);
        ringMaterial.uniforms.uColor!.value.set(...accent);
        ringMaterial.uniforms.uOpacity!.value = ringOpacity;
        ringMaterial.uniforms.uPulse!.value = entry.pulse;
      }
    }

    for (let index = 0; index < layout.connections.length; index++) {
      const mid = edgeMids[index]!;
      const screen = project(mid, pose, viewport);
      const far = screen ? farAmount(screen.depth) : 0;
      const lit = edgeLit[index]!;
      const strength = (edgeRest[index]! + (1 - edgeRest[index]!) * lit) * (1 - clamp01(edgeDim[index]! * 0.62 + far * 0.34 * (1 - 0.5 * lit)));
      const { source, target } = layout.connections[index]!;
      // Coloured by Section, a Connection runs from one Term's colour to the other's.
      [source, target].forEach((slug, end) => {
        const own = state.colourBySection ? mix(palette.edge, bySlug.get(slug)!.base, 0.7) : palette.edge;
        const colour = mix(background, mix(own, palette.accent, state.colourBySection ? 0 : lit * 0.82), strength);
        edgeColours.setXYZ(index * 2 + end, toLinear(colour[0]), toLinear(colour[1]), toLinear(colour[2]));
      });
    }
    edgeColours.needsUpdate = true;
    if (litIndices.length > 0) {
      const colours = new Float32Array(litIndices.length * 6);
      litIndices.forEach((index, i) => {
        for (let end = 0; end < 2; end++) {
          const vertex = index * 2 + end;
          colours.set([edgeColours.getX(vertex), edgeColours.getY(vertex), edgeColours.getZ(vertex)], i * 6 + end * 3);
        }
      });
      litEdges.geometry.setColors(colours);
      litMaterial.linewidth = 1 + (LIT_LINE_WIDTH - 1) * edgeLit[litIndices[0]!]!;
    }
  }

  function labelPriority({ node, label }: (typeof nodes)[number]) {
    if (node.slug === hovered) return 5;
    if (node.slug === state.selected) return 4;
    if (state.highlight?.has(node.slug)) return 3;
    if (label.classList.contains("is-focus")) return 2;
    if (label.classList.contains("is-near")) return 1.5;
    return 1;
  }

  // Semantic-zoom labels are a touch/narrow-screen treatment: on a desktop pointer at a narrow-to-
  // wide window the label pass is exactly what it always was (overlap culling only), so nothing a
  // desktop reader could see is hidden by the 28px rule.
  const coarsePointer = matchMedia("(pointer: coarse)");

  // The biggest Terms are named on every screen, and even in a crowd: they are the graph's landmarks.
  const alwaysNamed = mostConnected(layout.nodes);

  /** Names the Terms there is room to name; while a Term is open or a search is on, only the ones it lights up, until the reader zooms in to look around. */
  function drawLabels() {
    const home = framedDistance(layout.extent, viewport);
    // The threshold scales with the zoom: at the framed view a node must span 28px; zoomed 4x in it
    // need only span 7px (its diameter has quadrupled too), and zoomed out it must span more.
    const semantic = coarsePointer.matches || viewport.width < 800;
    const minDiameter = semantic ? LABEL_MIN_DIAMETER_PX * (pose.distance / home) : 0;
    const lookingAround = userHasZoomed && pose.distance < home * 0.6;
    const focused = (state.selected !== null || state.highlight !== null) && !lookingAround;
    const ordered = [...nodes].sort((a, b) => labelPriority(b) - labelPriority(a) || b.node.radius - a.node.radius);
    const items: LabelItem[] = [];
    const discs: { slug: string; x: number; y: number; radius: number }[] = [];
    const discOf = new Map<string, { x: number; y: number; radius: number }>();
    for (const entry of ordered) {
      const { node, mesh, label, width, height } = entry;
      const screen = project(node.position, pose, viewport);
      if (!screen) continue;
      const disc = { slug: node.slug, x: screen.x, y: screen.y, radius: mesh.scale.x * screen.scale };
      discOf.set(node.slug, disc);
      const dim = focused && label.classList.contains("is-dim");
      if (!dim) discs.push(disc); // a dimmed node is only backdrop: names may cross it
      // Semantic zoom: zooming reveals labels, so a label appears only once its node spans the (zoom-scaled) threshold
      // on screen. The Terms in focus, their neighbours and the biggest Terms are exempt.
      const lit = labelPriority(entry) > 1;
      const insist = lit || alwaysNamed.has(node.slug);
      if (dim || (!insist && projectedDiameter(mesh.scale.x, screen.scale) < minDiameter)) continue;
      items.push({ ...disc, width, height, insist, side: entry.side });
    }
    const placed = placeLabels(items, discs, viewport);
    for (const entry of nodes) {
      const { node, label, width } = entry;
      const spot = placed.get(node.slug);
      entry.side = spot?.side;
      if (!spot) {
        label.style.opacity = "0";
        // A hidden name still follows its node, so it never reappears from an old place.
        const disc = discOf.get(node.slug);
        if (disc) label.style.transform = `translate(${disc.x.toFixed(1)}px, ${(disc.y + disc.radius).toFixed(1)}px) translateX(-50%)`;
        continue;
      }
      // Hovering and zooming in keep dimmed labels (quieter), so names don't come and go under a passing pointer.
      label.style.opacity = (label.classList.contains("is-focus") ? 1 : 1 - 0.34 * entry.dim - 0.06 * (1 - entry.near)).toFixed(3);
      const scale = 1 + 0.13 * entry.glow + 0.05 * entry.selectedMix;
      label.style.transform = `translate(${(spot.left + width / 2).toFixed(1)}px, ${spot.top.toFixed(1)}px) translateX(-50%) scale(${scale.toFixed(3)})`;
    }
  }

  function frame(now: number) {
    frameId = 0;
    if (disposed || pageHidden) return;
    const dt = Math.min(0.05, Math.max(0, (now - lastStep) / 1000));
    lastStep = now;
    const animating = animate(dt);
    const spinnable = (options.autoRotate ?? true) && adaptive.autoRotate && animates() && !pressed && !hovered && !state.selected && !state.highlight;
    const rotating = spinnable && now - lastTouch > IDLE_BEFORE_ROTATING;
    if (rotating) pose = { ...pose, azimuth: pose.azimuth + AUTO_ROTATE_SPEED * dt };

    const [x, y, z] = cameraPosition(pose);
    camera.position.set(x, y, z);
    camera.lookAt(...pose.target);
    camera.updateMatrixWorld();
    const { width, height, coveredRight = 0 } = viewport;
    camera.setViewOffset(width, height, coveredRight / 2, 0, width, height); // also updates the projection

    // Depth cue for nodes: the farther behind the graph's centre line, the more they fade toward the page.
    for (const entry of nodes) {
      const screen = project(entry.node.position, pose, viewport);
      entry.far = screen ? farAmount(screen.depth) : 0;
    }
    updateVisuals();
    drawLabels();
    renderer.render(scene, camera);

    // Keep drawing while something moves (or is about to start rotating); otherwise rest until the next change.
    if (!onScreen) return;
    if (animating || rotating) frameId = requestAnimationFrame(frame);
    else if (spinnable) idleTimer = setTimeout(invalidate, Math.max(0, IDLE_BEFORE_ROTATING - (now - lastTouch)));
  }
  let lastStep = performance.now();

  function invalidate() {
    clearTimeout(idleTimer);
    if (disposed || pageHidden || frameId) return;
    lastStep = performance.now();
    frameId = requestAnimationFrame(frame);
  }

  // Pause the render loop while the page is hidden (tab switched, phone locked); resume on return.
  let pageHidden = document.hidden;
  const onVisibilityChange = () => {
    pageHidden = document.hidden;
    if (pageHidden) {
      cancelAnimationFrame(frameId);
      frameId = 0;
      clearTimeout(idleTimer);
    } else {
      invalidate();
    }
  };
  document.addEventListener("visibilitychange", onVisibilityChange);

  // --- size ----------------------------------------------------------------------------------
  const resize = () => {
    const width = container.clientWidth;
    const height = container.clientHeight;
    if (width === 0 || height === 0) return;
    viewport = { ...viewport, width, height };
    renderer.setPixelRatio(sharpPixelRatio(window.devicePixelRatio));
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    if (!userHasZoomed) setDistance(restingDistance());
    invalidate();
  };
  const observer = new ResizeObserver(resize);
  observer.observe(container);
  // Moving the window to another screen changes the pixel ratio without resizing the container. The query only matches
  // the ratio it was made for, so each change needs a new one.
  let ratioQuery: MediaQueryList;
  const watchPixelRatio = () => {
    ratioQuery = matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
    ratioQuery.addEventListener("change", onPixelRatioChange, { once: true });
  };
  const onPixelRatioChange = () => {
    resize();
    watchPixelRatio();
  };
  watchPixelRatio();
  const visibility = new IntersectionObserver((entries) => {
    onScreen = entries.at(-1)?.isIntersecting ?? true;
    if (onScreen) invalidate();
  });
  visibility.observe(container);

  // --- pointer: drag rotates, a click without a drag selects ---------------------------------
  // Cooperative gestures (the Google Maps `gestureHandling: "cooperative"` pattern): the canvas keeps
  // `touch-action: pan-y`, so the browser owns a one-finger vertical scroll — with native momentum —
  // and pointer events still reach us for horizontal drags and for the second finger. We never call
  // preventDefault for one finger. A one-finger drag locks to its dominant axis: mostly horizontal
  // rotates the graph here, mostly vertical is left to the page scroll (the browser then takes over
  // the pointer and we simply stop). Two fingers pinch-zoom (1x–4x of the framed distance) and orbit
  // by their centroid's movement; a touchmove/gesturestart guard keeps iOS Safari's own page pinch
  // from stealing that two-finger gesture, the one case where we'd otherwise lose the second pointer.
  let pressed: { id: number; x: number; y: number; startX: number; startY: number; dragged: boolean } | null = null;
  const activePointers = new Map<number, { x: number; y: number; type: string; pinched: boolean }>();
  let pinch: { ids: string; separation: number; distance: number; centroidX: number; centroidY: number } | null = null;
  let touchAxis: "undecided" | "rotate" | "scroll" = "undecided";
  let lastTap: { time: number; x: number; y: number } | null = null;
  const local = (event: PointerEvent) => {
    const box = canvas.getBoundingClientRect();
    return { x: event.clientX - box.left, y: event.clientY - box.top };
  };
  const touchEntries = () => [...activePointers.entries()].filter(([, point]) => point.type === "touch");

  /**
   * (Re)baselines the pinch whenever the set of touching fingers changes — a finger joining or
   * lifting mid-pinch must not be measured against the old baseline (that reads as a zoom jump).
   * Fingers that have pinched are marked, so their lifting never tap-selects.
   */
  const syncPinch = () => {
    const touches = touchEntries();
    if (touches.length < 2) {
      pinch = null;
      return;
    }
    for (const [, point] of touches) point.pinched = true;
    const a = touches[0]![1];
    const b = touches[1]![1];
    const idA = touches[0]![0];
    const idB = touches[1]![0];
    const ids = `${idA},${idB}`;
    if (!pinch || pinch.ids !== ids) {
      pinch = {
        ids,
        separation: Math.hypot(a.x - b.x, a.y - b.y),
        distance: pose.distance,
        centroidX: (a.x + b.x) / 2,
        centroidY: (a.y + b.y) / 2,
      };
    }
  };

  canvas.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    // A primary pointer starts a new gesture: drop any stale entries from a lost pointerup/cancel,
    // or every later gesture would be ignored as a "second finger". (Never mid-pinch.)
    if (event.isPrimary && !pinch) activePointers.clear();
    activePointers.set(event.pointerId, { x: event.clientX, y: event.clientY, type: event.pointerType, pinched: false });
    lastTouch = performance.now();
    coast = null;
    dragSpeed = { azimuth: 0, polar: 0, time: 0 };
    if (event.pointerType === "touch") {
      syncPinch();
      if (pinch) {
        pressed = null; // the first finger's drag/tap is cancelled by the second finger arriving
        userHasZoomed = true;
        invalidate();
        return;
      }
    }
    if (activePointers.size > 1) return;
    pressed = { id: event.pointerId, x: event.clientX, y: event.clientY, startX: event.clientX, startY: event.clientY, dragged: false };
    touchAxis = "undecided";
    // Touch pointers keep their implicit capture, so the browser's own pan (pan-y) can still take over;
    // a mouse/pen drag that leaves the canvas still needs the explicit capture.
    if (event.pointerType !== "touch") canvas.setPointerCapture(event.pointerId);
    invalidate();
  });
  canvas.addEventListener("pointermove", (event) => {
    const active = activePointers.get(event.pointerId);
    if (active) {
      active.x = event.clientX;
      active.y = event.clientY;
    }
    if (pinch && event.pointerType === "touch") {
      const touches = touchEntries().map(([, point]) => point);
      if (touches.length < 2) return;
      const a = touches[0]!;
      const b = touches[1]!;
      const separation = Math.hypot(a.x - b.x, a.y - b.y);
      const centroidX = (a.x + b.x) / 2;
      const centroidY = (a.y + b.y) / 2;
      const home = framedDistance(layout.extent, viewport);
      setDistance(pinchDistance(pinch.distance, separation / pinch.separation, home));
      pose = {
        ...pose,
        azimuth: pose.azimuth - (centroidX - pinch.centroidX) * 0.006,
        polar: clampPolar(pose.polar - (centroidY - pinch.centroidY) * 0.006),
      };
      pinch = { ...pinch, centroidX, centroidY };
      lastTouch = performance.now();
      invalidate();
      return;
    }
    if (pressed && event.pointerId === pressed.id) {
      const dx = event.clientX - pressed.x;
      const dy = event.clientY - pressed.y;
      if (event.pointerType === "touch" && touchAxis === "undecided") {
        const totalX = event.clientX - pressed.startX;
        const totalY = event.clientY - pressed.startY;
        if (Math.hypot(totalX, totalY) < DRAG_THRESHOLD * 2) return;
        touchAxis = Math.abs(totalY) > Math.abs(totalX) ? "scroll" : "rotate";
      }
      if (event.pointerType === "touch" && touchAxis === "scroll") {
        pressed.x = event.clientX;
        pressed.y = event.clientY;
        return; // the page is scrolling; the graph stays put
      }
      if (!pressed.dragged && Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
      pressed.dragged = true;
      pressed.x = event.clientX;
      pressed.y = event.clientY;
      pose = { ...pose, azimuth: pose.azimuth - dx * 0.006, polar: clampPolar(pose.polar - dy * 0.006) };
      lastTouch = performance.now();
      // The drag's recent speed, smoothed over a few events, so letting go carries on at the pace of the hand.
      const seconds = Math.max(0.004, (event.timeStamp - (dragSpeed.time || event.timeStamp - 16)) / 1000);
      dragSpeed = {
        azimuth: dragSpeed.azimuth * 0.6 + ((-dx * 0.006) / seconds) * 0.4,
        polar: dragSpeed.polar * 0.6 + ((-dy * 0.006) / seconds) * 0.4,
        time: event.timeStamp,
      };
      canvas.style.cursor = "grabbing";
      invalidate();
      return;
    }
    if (event.pointerType === "touch") return; // fingers don't hover
    const at = local(event);
    const over = pickNode(layout.nodes, pose, viewport, at.x, at.y);
    if (over !== hovered) {
      hovered = over;
      lastTouch = performance.now();
      if (over && animates()) {
        const entry = bySlug.get(over);
        if (entry) entry.pulse = 1; // a short, one-shot confirmation of the hover
      }
      applyColours();
      canvas.style.cursor = over ? "pointer" : "grab";
      invalidate();
    }
  });
  const release = (event: PointerEvent) => {
    const wasPinched = activePointers.get(event.pointerId)?.pinched ?? false;
    activePointers.delete(event.pointerId);
    syncPinch(); // the touch set changed: re-baseline any pinch that continues on the other fingers
    if (activePointers.size === 0) touchAxis = "undecided";
    if (!pressed || event.pointerId !== pressed.id) return;
    const wasDrag = pressed.dragged;
    const wasScroll = event.pointerType === "touch" && touchAxis === "scroll";
    pressed = null;
    canvas.style.cursor = hovered ? "pointer" : "grab";
    if (event.type === "pointerup" && wasDrag && animates() && event.timeStamp - dragSpeed.time < 60) {
      const limit = (speed: number) => Math.min(4, Math.max(-4, speed));
      coast = { azimuth: limit(dragSpeed.azimuth), polar: limit(dragSpeed.polar) };
    }
    if (event.type === "pointerup" && !wasDrag && !wasScroll && !wasPinched) {
      const at = local(event);
      if (event.pointerType === "touch") {
        // Double-tap toggles the semantic zoom and nothing else: it must not also tap-select (the
        // zoom has just moved every node, and a second selection would push a second history entry).
        // Timed by when the finger lifted, not by now: opening a Term on the first tap can keep a slow phone busy past the limit.
        const now = event.timeStamp;
        const home = framedDistance(layout.extent, viewport);
        if (lastTap && now - lastTap.time < 300 && Math.hypot(event.clientX - lastTap.x, event.clientY - lastTap.y) < 40) {
          const distance = doubleTapDistance(pose.distance, home);
          userHasZoomed = true;
          distanceGoal = distance;
          lastTap = null;
          // Zooming in centres on the tapped node when nothing is open (the camera springs there).
          if (distance < home && !state.selected) {
            const slug = pickNearestNode(layout.nodes, pose, viewport, at.x, at.y);
            const to = slug ? positions.get(slug) : undefined;
            if (to) cameraGoal = [...to] as Vec3;
          }
        } else {
          lastTap = { time: now, x: event.clientX, y: event.clientY };
          const slug = pickNearestNode(layout.nodes, pose, viewport, at.x, at.y);
          if (slug) onSelect(slug);
        }
      } else {
        const slug = pickNode(layout.nodes, pose, viewport, at.x, at.y);
        if (slug) onSelect(slug);
        else options.onClear?.();
      }
    }
    lastTouch = performance.now();
    invalidate();
  };
  canvas.addEventListener("pointerup", release);
  canvas.addEventListener("pointercancel", release);
  // A lost capture (browser took the gesture over) must not leave a stale pointer behind.
  canvas.addEventListener("lostpointercapture", (event) => {
    activePointers.delete(event.pointerId);
    syncPinch();
    if (pressed?.id === event.pointerId) pressed = null;
    if (activePointers.size === 0) touchAxis = "undecided";
  });
  // Two fingers belong to the graph's pinch/orbit, never to the page. Only iOS Safari needs help:
  // Chrome/Android honour `touch-action: pan-y` (no pinch-zoom token, so both pointers reach us),
  // and a non-passive touchmove listener there would make every scroll starting on the canvas wait
  // for the main thread. iOS Safari's trackpad-pinch twins (gesture events on macOS Safari) are left
  // alone for the same reason: cancelling gesturestart there would kill the pinch with no replacement,
  // while Chrome trackpad pinch arrives as Ctrl+wheel, handled below.
  const isiOSSafari =
    /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  if (isiOSSafari) {
    canvas.addEventListener(
      "touchmove",
      (event) => {
        if (event.touches.length >= 2) event.preventDefault();
      },
      { passive: false },
    );
    canvas.addEventListener("gesturestart" as never, (event: Event) => event.preventDefault());
  }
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
      distanceGoal = clampZoomDistance(distanceGoal * Math.exp(event.deltaY * 0.01), home);
      invalidate();
    },
    { passive: false },
  );
  canvas.style.cursor = "grab";

  // --- theme: the palette is read from CSS, so follow the page's theme -----------------------
  const themeObserver = new MutationObserver(refreshPalette);
  themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  reducedMotion.addEventListener("change", invalidate);

  refreshPalette();
  resize();

  return {
    update(next) {
      const selectionChanged = next.selected !== state.selected;
      const coveredChanged = (next.coveredRight ?? 0) !== (state.coveredRight ?? 0);
      state = next;
      applyColours();
      if ((selectionChanged || coveredChanged) && !userHasZoomed) {
        distanceGoal = restingDistance();
        // A deep link opens already framed.
        if (firstUpdate) setDistance(distanceGoal);
      }
      if (selectionChanged) {
        lastTouch = performance.now();
        coast = null;
        const to: Vec3 = (next.selected && positions.get(next.selected)) || [0, 0, 0];
        if (animates()) {
          if (!firstUpdate) cameraGoal = to;
          else {
            // A deep link opens already centred.
            cameraGoal = to;
            pose = { ...pose, target: to };
          }
        } // without motion the marked node changes in place and the view stays where the reader left it
        if (next.selected && animates()) {
          const entry = bySlug.get(next.selected);
          if (entry) entry.pulse = 1; // selecting also gets one brief pulse
        } else if (!next.selected && animates()) {
          for (const entry of nodes) entry.pulse = 0;
        }
      }
      firstUpdate = false;
      invalidate();
    },
    zoomBy(factor) {
      userHasZoomed = true;
      lastTouch = performance.now();
      distanceGoal = clampZoomDistance(distanceGoal / factor, framedDistance(layout.extent, viewport));
      invalidate();
    },
    resetView() {
      userHasZoomed = false;
      coast = null;
      lastTouch = performance.now();
      const { azimuth, polar } = homePose(layout.extent, viewport);
      // The short way round, however many turns the graph has made.
      const turn = Math.PI * 2;
      pose = { ...pose, azimuth: azimuth + Math.round((pose.azimuth - azimuth) / turn) * turn, polar };
      cameraGoal = (state.selected && animates() && positions.get(state.selected)) || [0, 0, 0];
      distanceGoal = restingDistance();
      invalidate();
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(idleTimer);
      labelSize.disconnect();
      observer.disconnect();
      ratioQuery.removeEventListener("change", onPixelRatioChange);
      visibility.disconnect();
      themeObserver.disconnect();
      reducedMotion.removeEventListener("change", invalidate);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      sphere.dispose();
      ringPlane.dispose();
      edgeGeometry.dispose();
      edgeMaterial.dispose();
      litEdges.geometry.dispose();
      litMaterial.dispose();
      for (const { material, ringMaterial } of nodes) {
        material.dispose();
        ringMaterial.dispose();
      }
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
      labelLayer.remove();
      probe.remove();
    },
  };
}
