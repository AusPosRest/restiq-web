"use client";

// GET-and-render loader for POS views: loading is derived (a result for the
// current path + attempt hasn't landed yet), so no state is set synchronously
// inside effects and every view gets retry for free. Mirrors /admin's
// use-admin-load.ts / /ops's use-ops-load.ts.
import { useCallback, useEffect, useState } from "react";
import { DIRECT_API } from "@/lib/direct-api";
import { recallAnswer } from "@/lib/last-loaded";
import { isServerDown, useServerDown } from "@/lib/server-link";
import { lastLoadedFrom } from "@/lib/till-api";
import { posApi } from "./api";

interface Landed<T> {
  path: string;
  attempt: number;
  value: T | null;
  failed: boolean;
  loadedAt: number;
  /** The server stopped answering since this was loaded, or it came from the saved copy. */
  stale: boolean;
  /** It came from the saved copy: this screen has never had a live answer. */
  fromSaved: boolean;
}

export interface PosLoad<T> {
  loading: boolean;
  failed: boolean;
  data: T | null;
  retry: () => void;
  /** Re-fetch in the background, keeping what's shown (restiq-web#374). */
  refresh: () => Promise<void>;
  /** restiq-web#610: when `data` was loaded, while it is not live - show it with that time and view only. Null when live, and always without `keepLast`. */
  savedAt: number | null;
}

/**
 * `keepLast` (restiq-web#610, app build only): without the server, show what this read returned last
 * and replace it by itself when the server answers again. Never set it on a bill, payment or refund screen.
 */
export function usePosLoad<T>(path: string, { keepLast = false }: { keepLast?: boolean } = {}): PosLoad<T> {
  const keeps = keepLast && DIRECT_API;
  const down = useServerDown();
  const [attempt, setAttempt] = useState(0);
  const [landed, setLanded] = useState<Landed<T> | null>(null);

  useEffect(() => {
    let cancelled = false;
    void posApi<T>(path)
      .then((value) => {
        if (!cancelled) setLanded({ path, attempt, value, failed: false, loadedAt: Date.now(), stale: false, fromSaved: false });
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        const last = keeps ? lastLoadedFrom<T>(error) : null;
        setLanded({ path, attempt, value: last?.value ?? null, failed: last === null, loadedAt: last?.savedAt ?? 0, stale: last !== null, fromSaved: last !== null });
      });
    return () => {
      cancelled = true;
    };
  }, [path, attempt, keeps]);

  // restiq-web#610: the server stopped answering while this is on screen. An order changed since it
  // was loaded has a newer saved copy (each change saves the order it returned), so that one shows.
  if (keeps && down && landed && !landed.stale && !landed.failed) {
    const saved = recallAnswer<T>(`/pos/v1/${landed.path}`);
    setLanded(saved && saved.savedAt > landed.loadedAt ? { ...landed, value: saved.value, loadedAt: saved.savedAt, stale: true } : { ...landed, stale: true });
  }

  // ... and it answers again: load the live version. If that is refused, a saved copy makes way for the
  // plain error; what was loaded live on this screen stays, as after any failed refresh (a counter
  // sale with cash already entered must not be blanked).
  const waiting = landed !== null && landed.path === path && landed.stale && !down;
  useEffect(() => {
    if (!waiting) return;
    let cancelled = false;
    void posApi<T>(path)
      .then((value) => {
        if (!cancelled) setLanded((prev) => (prev?.path === path ? { ...prev, value, failed: false, loadedAt: Date.now(), stale: false, fromSaved: false } : prev));
      })
      .catch(() => {
        if (cancelled || isServerDown()) return;
        setLanded((prev) => {
          if (prev?.path !== path) return prev;
          return prev.fromSaved ? { ...prev, value: null, failed: true, stale: false } : { ...prev, stale: false };
        });
      });
    return () => {
      cancelled = true;
    };
  }, [waiting, path]);

  // restiq-web#374: a quiet re-fetch - no loading or failed flip, and a
  // failure keeps the data already shown. Only replaces the attempt it was
  // asked from, so a retry() in between wins.
  const refresh = useCallback(() => {
    return posApi<T>(path)
      .then((value) => setLanded((prev) => (prev && prev.path === path && prev.attempt === attempt && !prev.failed ? { ...prev, value, loadedAt: Date.now(), stale: false, fromSaved: false } : prev)))
      .catch(() => undefined);
  }, [path, attempt]);

  const current = landed !== null && landed.path === path && landed.attempt === attempt ? landed : null;
  return {
    loading: current === null,
    failed: current?.failed ?? false,
    data: current && !current.failed ? current.value : null,
    retry: () => setAttempt((n) => n + 1),
    refresh,
    savedAt: current?.stale ? current.loadedAt : null,
  };
}
