"use client";

// Bump/recall/refire (EXPERIENCE.md: "every action is a single tap with no
// confirmation... failed bump/recall re-queues the action visually and
// retries - the cook taps once, the system owns delivery"). One automatic
// retry after a short delay covers a transient blip without masking a real,
// persistent failure behind silent infinite retries - a still-failing action
// surfaces its error and stays re-tappable by another tap, same one-tap
// contract, rather than spinning forever.
//
// Issue #281: `optimistic` lets the board take a ticket off screen the moment
// BUMP is tapped (`onBump`) and put it back if the bump finally fails
// (`onBumpFailed`), so a tap feels instant instead of waiting on the server.
// Issue #282: Expo's SERVE (order-level, keyed by order id) rides the same
// pending/retry/error machinery with its own `onServe`/`onServeFailed` pair.
import { useRef, useState } from "react";
import { bumpTicket, recallTicket, refireTicket, serveOrder, startTicket } from "../../api";

const RETRY_DELAY_MS = 2_000;

/** A cook can't act on "Cannot POST /kitchen/v1/tickets/<uuid>/start" (issue #287
 * showed exactly that on a card), so a message carrying a URL is replaced with
 * plain words. A real message from the kitchen API ("Ticket already bumped")
 * passes through unchanged. */
export function cookMessage(error: unknown): string {
  const raw = error instanceof Error ? error.message.trim() : "";
  if (!raw || raw.includes("/") || raw.length > 80) return "That didn't reach the kitchen";
  return raw;
}

export interface TicketActions {
  /** Ticket ids with an action currently in flight (including its one auto-retry) - the button shows a busy state and ignores further taps. */
  pendingIds: ReadonlySet<string>;
  /** Ticket id -> the message from the most recent failed attempt, cleared on the next tap. */
  errors: Readonly<Record<string, string>>;
  /** START: cooking began. (`bump` is READY - the internal name kept from the API.) */
  start: (ticketId: string) => void;
  bump: (ticketId: string) => void;
  recall: (ticketId: string) => void;
  refire: (ticketId: string) => void;
  /** Expo only: marks the order served (the id is an order id, not a ticket id). */
  serve: (orderId: string) => void;
}

export interface OptimisticActions {
  onStart?: (ticketId: string) => void;
  onStartFailed?: (ticketId: string) => void;
  onBump?: (ticketId: string) => void;
  onBumpFailed?: (ticketId: string) => void;
  onServe?: (orderId: string) => void;
  onServeFailed?: (orderId: string) => void;
}

/** `onSettled` re-polls the board immediately on success (see use-station-queue.ts's `refresh`) so the board updates within this action, not the rest of the 5s interval. */
export function useTicketActions(onSettled: () => void, optimistic?: OptimisticActions): TicketActions {
  const [pendingIds, setPendingIds] = useState<Set<string>>(new Set());
  const [errors, setErrors] = useState<Record<string, string>>({});
  const retried = useRef<Set<string>>(new Set());

  function setPending(ticketId: string, isPending: boolean) {
    setPendingIds((prev) => {
      const next = new Set(prev);
      if (isPending) next.add(ticketId);
      else next.delete(ticketId);
      return next;
    });
  }

  function run(ticketId: string, action: (id: string) => Promise<unknown>, onFailed?: (id: string) => void) {
    retried.current.delete(ticketId);
    setErrors((prev) => {
      if (!(ticketId in prev)) return prev;
      const rest = { ...prev };
      delete rest[ticketId];
      return rest;
    });
    setPending(ticketId, true);

    async function attempt() {
      try {
        await action(ticketId);
        setPending(ticketId, false);
        onSettled();
      } catch (error) {
        if (!retried.current.has(ticketId)) {
          retried.current.add(ticketId);
          setTimeout(() => void attempt(), RETRY_DELAY_MS);
          return;
        }
        setPending(ticketId, false);
        setErrors((prev) => ({ ...prev, [ticketId]: cookMessage(error) }));
        onFailed?.(ticketId);
      }
    }

    void attempt();
  }

  return {
    pendingIds,
    errors,
    start: (ticketId) => {
      optimistic?.onStart?.(ticketId);
      run(ticketId, startTicket, optimistic?.onStartFailed);
    },
    bump: (ticketId) => {
      optimistic?.onBump?.(ticketId);
      run(ticketId, bumpTicket, optimistic?.onBumpFailed);
    },
    serve: (orderId) => {
      optimistic?.onServe?.(orderId);
      run(orderId, serveOrder, optimistic?.onServeFailed);
    },
    recall: (ticketId) => run(ticketId, recallTicket),
    refire: (ticketId) => run(ticketId, refireTicket),
  };
}
