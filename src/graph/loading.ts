// The loading screen: the title, revealed word by word, over a thin progress bar. It covers the page while the
// graph data and Three.js load and goes away when the graph is ready (or can't be drawn). Plain DOM, so it can
// appear before React and the graph's chunk have even arrived.

/** What has finished so far, in order. */
export const LOADING_STAGES = ["started", "data", "graph-code", "ready"] as const;
export type LoadingStage = (typeof LOADING_STAGES)[number];

const PROGRESS: Record<LoadingStage, number> = { started: 0, data: 0.4, "graph-code": 0.8, ready: 1 };

/** How full the progress bar is (0 to 1) once `stage` has finished. */
export function loadingProgress(stage: LoadingStage): number {
  return PROGRESS[stage];
}

/** The title's words, in order. */
export function titleWords(title: string): string[] {
  return title.split(/\s+/).filter(Boolean);
}

export interface LoadingScreen {
  advance(stage: LoadingStage): void;
  /** Takes the screen away (after a short fade, unless the reader prefers reduced motion). */
  finish(): void;
}

/** The longest the screen may stay: if the graph never reports ready, the page must still be usable. */
const GIVE_UP_MS = 20_000;
const FADE_MS = 400;

/** Covers the page with the loading screen. `title` comes from the page itself so it shows before any data arrives. */
export function showLoadingScreen(title: string, label: string): LoadingScreen {
  const screen = document.createElement("div");
  screen.className = "loading-screen";
  screen.setAttribute("role", "group");
  screen.setAttribute("aria-label", label);

  const heading = document.createElement("p");
  heading.className = "loading-title";
  heading.setAttribute("aria-hidden", "true");
  titleWords(title).forEach((word, index) => {
    const span = document.createElement("span");
    span.className = "loading-word";
    span.textContent = word;
    span.style.setProperty("--word", String(index));
    heading.append(span, " ");
  });

  const bar = document.createElement("progress");
  bar.className = "loading-bar";
  bar.max = 1;
  bar.value = loadingProgress("started");
  bar.setAttribute("aria-label", label);

  screen.append(heading, bar);
  document.body.append(screen);

  let finished = false;
  const remove = () => screen.remove();
  const finish = () => {
    if (finished) return;
    finished = true;
    clearTimeout(giveUp);
    bar.value = 1;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return remove();
    screen.classList.add("loading-done");
    setTimeout(remove, FADE_MS);
  };
  const giveUp = setTimeout(finish, GIVE_UP_MS);

  return {
    advance(stage) {
      if (!finished) bar.value = Math.max(bar.value, loadingProgress(stage));
    },
    finish,
  };
}
