import { useSyncExternalStore } from "react";

/** Under this the panel is a swipe carousel (about 800px). Keep in step with the carousel's media query in `carousel.css`. */
export const NARROW_QUERY = "(max-width: 49.99rem)";

const subscribe = (notify: () => void) => {
  const query = matchMedia(NARROW_QUERY);
  query.addEventListener("change", notify);
  return () => query.removeEventListener("change", notify);
};

/** True on screens narrower than about 800px; follows the window as it is resized or turned. */
export function useNarrowScreen(): boolean {
  return useSyncExternalStore(subscribe, () => matchMedia(NARROW_QUERY).matches, () => false);
}
