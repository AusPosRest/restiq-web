"use client";

// GET-and-render loader for one-shot KDS reads (the station picker's station
// list). Mirrors src/app/pos/use-pos-load.ts exactly - loading is derived (no
// landed result for this path+attempt yet), so no state is set synchronously
// inside the effect body. The live-polling station queue has its own hook
// (station/use-station-queue.ts) since it needs stale-on-failure, not retry-
// and-blank.
import { useEffect, useState } from "react";
import { useServerDown } from "@/lib/server-link";
import { lastLoadedFrom } from "@/lib/till-api";

interface Landed<T> {
  path: string;
  attempt: number;
  value: T | null;
  failed: boolean;
  /** restiq-web#610: the saved copy, shown because the server gave no answer. */
  saved: boolean;
}

export interface KdsLoad<T> {
  loading: boolean;
  failed: boolean;
  data: T | null;
  retry: () => void;
}

export function useKdsLoad<T>(path: string, load: (path: string) => Promise<T>): KdsLoad<T> {
  const serverDown = useServerDown();
  const [attempt, setAttempt] = useState(0);
  const [landed, setLanded] = useState<Landed<T> | null>(null);

  useEffect(() => {
    let cancelled = false;
    void load(path)
      .then((value) => {
        if (!cancelled) setLanded({ path, attempt, value, failed: false, saved: false });
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        const last = lastLoadedFrom<T>(error);
        setLanded({ path, attempt, value: last?.value ?? null, failed: last === null, saved: last !== null });
      });
    return () => {
      cancelled = true;
    };
  }, [path, attempt, load]);

  // restiq-web#610: the server answers again - swap the saved copy for the live one.
  const waiting = landed !== null && landed.saved && !serverDown;
  useEffect(() => {
    if (!waiting) return;
    let cancelled = false;
    void load(path)
      .then((value) => {
        if (!cancelled) setLanded((prev) => (prev?.path === path ? { ...prev, value, saved: false } : prev));
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [waiting, path, load]);

  const current = landed !== null && landed.path === path && landed.attempt === attempt ? landed : null;
  return {
    loading: current === null,
    failed: current?.failed ?? false,
    data: current && !current.failed ? current.value : null,
    retry: () => setAttempt((n) => n + 1),
  };
}
