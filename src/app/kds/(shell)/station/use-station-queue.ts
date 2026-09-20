"use client";

// K1's ~5s poll (SPEC CAP-2/EXPERIENCE.md: "tickets arrive by ~5s poll").
// Unlike usePosLoad/useKdsLoad's retry-and-blank shape, a failed poll here
// must keep the last-known board on screen (EXPERIENCE.md State Patterns:
// "failed poll keeps the last-known board, shows the reconnecting notice
// with age of data" - never blank-and-repaint, a wall display that goes
// blank is an incident). `refresh()` lets a caller (a just-issued
// start/ready/reopen) force an immediate re-poll instead of waiting out the
// rest of the interval, without disturbing the stale-on-failure contract.
//
// Issue #281/#283: two optimistic layers make a tap feel instant.
// `hide(id)` takes a ticket off the board the moment READY is tapped;
// `markStarted(id)` flips a NEW ticket to COOKING the moment START is tapped.
// Each id is dropped from its set as soon as a poll shows the server caught up
// (ticket gone / now preparing), so a later reopen shows the real state;
// `unhide` / `unmarkStarted` undo the layer if the action finally fails.
import { useEffect, useMemo, useState } from "react";
import { stationQueue, type TicketView } from "../../api";

const POLL_MS = 5_000;

interface QueueState {
  path: string;
  tickets: TicketView[] | null;
  failed: boolean;
  lastUpdatedAt: number | null;
  hidden: ReadonlySet<string>;
  started: ReadonlySet<string>;
}

export interface StationQueueLoad {
  /** True only until the first poll for this station has ever landed (success or failure) - never true again on a later poll cycle, so the board is never blanked mid-service. */
  loading: boolean;
  /** Last known-good tickets with the optimistic layers applied. Stays populated through poll failures. */
  tickets: TicketView[] | null;
  /** True when the most recent poll attempt failed - `tickets` above is still the last-known-good snapshot. */
  failed: boolean;
  /** Epoch ms of the last successful poll, for the "last updated Xs ago" reconnecting notice. */
  lastUpdatedAt: number | null;
  /** Forces an immediate poll now (e.g. right after an action) instead of waiting out the rest of the interval. */
  refresh: () => void;
  /** Takes a ticket off the board right now (optimistic READY). */
  hide: (ticketId: string) => void;
  /** Puts an optimistically hidden ticket back (its READY failed). */
  unhide: (ticketId: string) => void;
  /** Shows a ticket as COOKING right now (optimistic START). */
  markStarted: (ticketId: string) => void;
  /** Shows a ticket as NEW again (its START failed). */
  unmarkStarted: (ticketId: string) => void;
}

function withId(set: ReadonlySet<string>, id: string): ReadonlySet<string> {
  return new Set(set).add(id);
}

function withoutId(set: ReadonlySet<string>, id: string): ReadonlySet<string> {
  const rest = new Set(set);
  rest.delete(id);
  return rest;
}

export function useStationQueue(outletId: string, stationId: string): StationQueueLoad {
  const path = `${outletId}/${stationId}`;
  const [state, setState] = useState<QueueState>({ path, tickets: null, failed: false, lastUpdatedAt: null, hidden: new Set(), started: new Set() });
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    let cancelled = false;

    async function poll() {
      try {
        const next = await stationQueue(outletId, stationId);
        if (cancelled) return;
        const listed = new Set(next.map((ticket) => ticket.id));
        const stillQueued = new Set(next.filter((ticket) => ticket.status === "queued").map((ticket) => ticket.id));
        setState((prev) =>
          prev.path === path
            ? {
                path,
                tickets: next,
                failed: false,
                lastUpdatedAt: Date.now(),
                hidden: new Set([...prev.hidden].filter((id) => listed.has(id))),
                started: new Set([...prev.started].filter((id) => stillQueued.has(id))),
              }
            : prev,
        );
      } catch {
        if (cancelled) return;
        setState((prev) => (prev.path === path ? { ...prev, failed: true } : prev));
      }
    }

    void poll();
    const id = setInterval(poll, POLL_MS);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [path, outletId, stationId, nonce]);

  const current = state.path === path ? state : null;
  const polled = current?.tickets ?? null;
  const hidden = current?.hidden;
  const started = current?.started;
  const tickets = useMemo(() => {
    if (!polled || !hidden || !started) return polled;
    const startedAt = new Date().toISOString();
    return polled
      .filter((ticket) => !hidden.has(ticket.id))
      .map((ticket) => (started.has(ticket.id) && ticket.status === "queued" ? { ...ticket, status: "preparing" as const, startedAt } : ticket));
  }, [polled, hidden, started]);

  const update = (change: (prev: QueueState) => Partial<QueueState>) => setState((prev) => (prev.path === path ? { ...prev, ...change(prev) } : prev));

  return {
    loading: current === null || (current.tickets === null && !current.failed),
    tickets,
    failed: current?.failed ?? false,
    lastUpdatedAt: current?.lastUpdatedAt ?? null,
    refresh: () => setNonce((n) => n + 1),
    hide: (ticketId) => update((prev) => ({ hidden: withId(prev.hidden, ticketId) })),
    unhide: (ticketId) => update((prev) => ({ hidden: withoutId(prev.hidden, ticketId) })),
    markStarted: (ticketId) => update((prev) => ({ started: withId(prev.started, ticketId) })),
    unmarkStarted: (ticketId) => update((prev) => ({ started: withoutId(prev.started, ticketId) })),
  };
}
