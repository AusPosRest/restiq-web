"use client";

// Polling variant of use-pos-load.ts for the live floor (issue #268): the
// first fetch behaves like usePosLoad (loading -> data/failed), every
// subsequent tick is silent (old data stays on screen, a failed tick just
// flips `stale` rather than clearing data). Paused while the tab is hidden -
// no point burning a poll nobody can see - and refreshed immediately when it
// becomes visible again.
import { useEffect, useState } from "react";
import { posApi } from "./api";

export interface LiveLoad<T> {
  loading: boolean;
  failed: boolean;
  /** The last background poll failed; `data` is still the previous, still-valid payload. */
  stale: boolean;
  data: T | null;
  reload: () => void;
}

export function useLiveLoad<T>(path: string, intervalMs: number): LiveLoad<T> {
  const [state, setState] = useState<{ loading: boolean; failed: boolean; stale: boolean; data: T | null }>({
    loading: true,
    failed: false,
    stale: false,
    data: null,
  });
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let cancelled = false;

    async function run() {
      try {
        const value = await posApi<T>(path);
        if (cancelled) return;
        setState({ loading: false, failed: false, stale: false, data: value });
      } catch {
        if (cancelled) return;
        setState((prev) =>
          prev.data === null ? { loading: false, failed: true, stale: false, data: null } : { loading: false, failed: false, stale: true, data: prev.data },
        );
      }
    }

    void run();
    const interval = setInterval(() => {
      if (document.visibilityState !== "hidden") void run();
    }, intervalMs);
    const onVisible = () => {
      if (document.visibilityState !== "hidden") void run();
    };
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      cancelled = true;
      clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [path, intervalMs, tick]);

  return { ...state, reload: () => setTick((n) => n + 1) };
}
