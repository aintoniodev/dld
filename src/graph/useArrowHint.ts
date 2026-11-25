import { useCallback, useEffect, useRef, useState } from "react";
import { pagePreferences } from "./preferences.ts";

/**
 * The one-time hint that ← → browse Terms. It shows the first time a panel opens on a device that has never
 * seen it, stays while that panel is open, and is remembered as seen from that moment, so a reload won't show it again.
 */
export function useArrowHint(panelOpen: boolean): { visible: boolean; dismiss(): void } {
  const [visible, setVisible] = useState(false);
  const shown = useRef(false);

  useEffect(() => {
    if (!panelOpen) {
      setVisible(false);
      return;
    }
    if (shown.current || pagePreferences().get().arrowHintSeen) return;
    shown.current = true;
    pagePreferences().markArrowHintSeen();
    setVisible(true);
  }, [panelOpen]);

  const dismiss = useCallback(() => setVisible(false), []);
  return { visible, dismiss };
}
