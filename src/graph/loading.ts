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


/** Advances the server-rendered placeholder without blocking the rest of the page. */
export function graphLoadingScreen(screen: HTMLElement): LoadingScreen {
  const bar = screen.querySelector("progress");
  let finished = false;
  const remove = () => screen.remove();
  const finish = () => {
    if (finished) return;
    finished = true;
    clearTimeout(giveUp);
    if (bar) bar.value = 1;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return remove();
    screen.classList.add("loading-done");
    const fades = screen.getAnimations().map((animation) => animation.finished);
    void Promise.allSettled(fades).then(remove);
  };
  const giveUp = setTimeout(finish, GIVE_UP_MS);

  return {
    advance(stage) {
      if (!finished && bar) bar.value = Math.max(bar.value, loadingProgress(stage));
    },
    finish,
  };
}
