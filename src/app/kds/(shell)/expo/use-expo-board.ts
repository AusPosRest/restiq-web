"use client";

// K2's ~5s poll (SPEC CAP-3/EXPERIENCE.md), copied from station's
// use-station-queue.ts convention (issue #66's documented poll shape):
// stale-on-failure - a failed poll keeps the last-known board on screen and
// surfaces the reconnecting notice instead of ever blanking a wall display.
//
// Issue #282: `hide(orderId)` takes an order off the board the instant it is
// served (before the server answers). A hidden id stays hidden only while the
// latest poll still lists that order as ready - once it is served, cooking
// again (a recall) or gone, it is dropped from the set. `unhide` puts it back
// if the serve finally fails. `refresh()` re-polls right after an action.
import { useEffect, useMemo, useState } from "react";
import { expoBoard, type ExpoOrderView } from "../../api";
import { expoPhase } from "./expo-state";

const POLL_MS = 5_000;

interface BoardState {
  outletId: string;
  orders: ExpoOrderView[] | null;
  failed: boolean;
  lastUpdatedAt: number | null;
  hidden: ReadonlySet<string>;
}

export interface ExpoBoardLoad {
  /** True only until the first poll has ever landed (success or failure) - never true again on a later cycle. */
  loading: boolean;
  /** Last known-good orders, minus any optimistically hidden. Stays populated through poll failures. */
  orders: ExpoOrderView[] | null;
  /** True when the most recent poll attempt failed - `orders` is still the last-known-good snapshot. */
  failed: boolean;
  /** Epoch ms of the last successful poll, for the "last updated Xs ago" reconnecting notice. */
  lastUpdatedAt: number | null;
  /** Forces an immediate poll now (right after a serve) instead of waiting out the interval. */
  refresh: () => void;
  /** Takes an order off the board right now (optimistic serve). */
  hide: (orderId: string) => void;
  /** Puts an optimistically hidden order back (its serve failed). */
  unhide: (orderId: string) => void;
}

export function useExpoBoard(outletId: string): ExpoBoardLoad {
  const [state, setState] = useState<BoardState>({ outletId, orders: null, failed: false, lastUpdatedAt: null, hidden: new Set() });
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    let cancelled = false;

    async function poll() {
      try {
        const next = await expoBoard(outletId);
        if (cancelled) return;
        const stillReady = new Set(next.filter((order) => expoPhase(order) === "ready").map((order) => order.orderId));
        setState((prev) =>
          prev.outletId === outletId
            ? { outletId, orders: next, failed: false, lastUpdatedAt: Date.now(), hidden: new Set([...prev.hidden].filter((id) => stillReady.has(id))) }
            : prev,
        );
      } catch {
        if (cancelled) return;
        setState((prev) => (prev.outletId === outletId ? { ...prev, failed: true } : prev));
      }
    }

    void poll();
    const id = setInterval(poll, POLL_MS);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [outletId, nonce]);

  const current = state.outletId === outletId ? state : null;
  const polled = current?.orders ?? null;
  const hidden = current?.hidden;
  const orders = useMemo(() => (polled && hidden ? polled.filter((order) => !hidden.has(order.orderId)) : polled), [polled, hidden]);

  return {
    loading: current === null || (current.orders === null && !current.failed),
    orders,
    failed: current?.failed ?? false,
    lastUpdatedAt: current?.lastUpdatedAt ?? null,
    refresh: () => setNonce((n) => n + 1),
    hide: (orderId) => setState((prev) => (prev.outletId === outletId ? { ...prev, hidden: new Set(prev.hidden).add(orderId) } : prev)),
    unhide: (orderId) =>
      setState((prev) => {
        if (prev.outletId !== outletId) return prev;
        const rest = new Set(prev.hidden);
        rest.delete(orderId);
        return { ...prev, hidden: rest };
      }),
  };
}
