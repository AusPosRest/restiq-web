"use client";

// restiq-web#374: an open till re-reads the menu so a dish the owner marks
// sold out (or back on) shows on the tiles without a reload - when the tab
// comes back into view, and on a timer while it is visible.
import { useEffect } from "react";

// ponytail: a 30 s poll per open till; move to a push/SSE signal if menus get large or tills get many.
export const MENU_REFRESH_MS = 30_000;

/** `refresh` should be stable (usePosLoad's is). The table map reuses this with a shorter interval (restiq-web#472). */
export function useMenuRefresh(refresh: () => void, intervalMs = MENU_REFRESH_MS) {
  useEffect(() => {
    function refreshIfVisible() {
      if (document.visibilityState === "visible") refresh();
    }
    const timer = setInterval(refreshIfVisible, intervalMs);
    document.addEventListener("visibilitychange", refreshIfVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refreshIfVisible);
    };
  }, [refresh, intervalMs]);
}
