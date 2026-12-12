"use client";

// Live-polling loader for O8: EXPERIENCE.md forbids auto-reordering a table
// under the operator's cursor, so a background poll never overwrites what is
// on screen - it lands in `pending` and surfaces as an "N updates - refresh"
// chip; clicking the chip promotes the already-fetched snapshot instantly.
// A poll that changed no rows only moves the "Updated ... ago" time; a failed
// poll shows "Updating paused" until a later poll succeeds (#570).
// Mirrors useOpsLoad's derived-loading pattern (loading is "no landed result
// for this path + attempt yet", never a setState inside the effect body).
import { useEffect, useState } from "react";
import { opsApi, SyncHealthResult } from "../api";

const POLL_MS = 30_000;

/** Rows that differ between two snapshots (by id, or added/removed) - the "N" in the refresh chip. Pure, unit-tested. */
export function diffCount(shown: SyncHealthResult | null, next: SyncHealthResult): number {
  if (!shown) return 0;
  const prior = new Map(shown.devices.map((d) => [d.deviceId, JSON.stringify(d)]));
  const nextIds = new Set(next.devices.map((d) => d.deviceId));
  let changed = 0;
  for (const device of next.devices) {
    if (prior.get(device.deviceId) !== JSON.stringify(device)) changed += 1;
  }
  for (const id of prior.keys()) {
    if (!nextIds.has(id)) changed += 1;
  }
  return changed;
}

interface Landed {
  path: string;
  attempt: number;
  value: SyncHealthResult | null;
  failed: boolean;
}

export interface LiveSyncHealth {
  loading: boolean;
  failed: boolean;
  data: SyncHealthResult | null;
  pendingCount: number;
  /** The last background poll failed - the shown snapshot is not being kept up to date. */
  paused: boolean;
  refresh: () => void;
  retry: () => void;
  /** Poll once now (the "Retry" next to "Updating paused"). */
  pollNow: () => void;
}

function poll(path: string, onValue: (value: SyncHealthResult) => void, onFail: () => void): void {
  void opsApi<SyncHealthResult>(path).then(onValue).catch(onFail);
}

export function useLiveSyncHealth(path: string): LiveSyncHealth {
  const [attempt, setAttempt] = useState(0);
  const [landed, setLanded] = useState<Landed | null>(null);
  const [pending, setPending] = useState<SyncHealthResult | null>(null);
  const [paused, setPaused] = useState(false);

  const current = landed !== null && landed.path === path && landed.attempt === attempt ? landed : null;
  const shown = current && !current.failed ? current.value : null;
  // A poll that changed no rows is safe to show at once: only its "generated at" time is new.
  const unchanged = shown !== null && pending !== null && diffCount(shown, pending) === 0;
  const data = unchanged ? pending : shown;

  useEffect(() => {
    let cancelled = false;
    void opsApi<SyncHealthResult>(path)
      .then((value) => {
        if (!cancelled) setLanded({ path, attempt, value, failed: false });
      })
      .catch(() => {
        if (!cancelled) setLanded({ path, attempt, value: null, failed: true });
      });

    const id = setInterval(() => {
      poll(
        path,
        (value) => {
          if (cancelled) return;
          setPending(value);
          setPaused(false);
        },
        () => {
          if (!cancelled) setPaused(true);
        },
      );
    }, POLL_MS);

    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [path, attempt]);

  function refresh(): void {
    if (pending) {
      setLanded({ path, attempt, value: pending, failed: false });
      setPending(null);
      return;
    }
    setAttempt((n) => n + 1);
  }

  return {
    loading: current === null,
    failed: current?.failed ?? false,
    data,
    pendingCount: pending && !unchanged ? diffCount(data, pending) : 0,
    paused,
    refresh,
    retry: () => setAttempt((n) => n + 1),
    pollNow: () =>
      poll(
        path,
        (value) => {
          setPending(value);
          setPaused(false);
        },
        () => setPaused(true),
      ),
  };
}
