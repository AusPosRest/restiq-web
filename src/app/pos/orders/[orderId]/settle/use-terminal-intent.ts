"use client";

// The settle / counter screens' half of the simulated card terminal (issue
// #188, restiq-backend#130 - ADR-001/ADR-010). Owns one intent at a time:
// `send` creates it, the effect polls it (immediately, then on
// src/lib/payment-intent.ts's cadence) until it is over, `cancel` closes it
// on the server, `dismiss` clears it locally so the keypad comes back. When
// a poll lands `succeeded` the caller is told once (`onSettled`) so it can
// re-read the bill - the tender the terminal wrote is on the server, never
// invented here.
//
// No terminal (issue #407): the POS has no device list of its own, so the
// first `no_terminal` refusal is the signal - `available` turns false and
// stays false for this tab's session, and callers stop offering the option.
//
// Stripe readers (restiq-web#429): when the outlet has registered readers the
// intent goes to the picked one (`readerId`), the server drives the reader,
// and the same poll below sees it succeed or fail. `simulate` presents a test
// card - offered only for a test payment (restiq-web#468: a simulated reader or
// the built-in fake terminal); a 404 still hides it as a safety net.
import { useEffect, useRef, useState } from "react";
import {
  isActiveIntent,
  mergeIntentPoll,
  nextIntentPollMs,
  type PaymentIntentView,
} from "@/lib/payment-intent";
import {
  cancelPaymentIntent,
  createPaymentIntent,
  getPaymentIntent,
  listCardReaders,
  getActiveBillIntent,
  listPendingPaymentIntents,
  PosApiError,
  simulatePaymentIntent,
  type CardReaderView,
  type GuestPaymentHold,
} from "../../../api";
import { defaultReaderId, readRememberedReader, rememberReader, showSimulateControls } from "./card-reader-state";

// Same per-tab, best-effort storage posture as terminal-binding.ts.
const NO_TERMINAL_KEY = "pos:no-terminal";

function readNoTerminal(): boolean {
  try {
    return window.sessionStorage.getItem(NO_TERMINAL_KEY) === "1";
  } catch {
    return false;
  }
}

function saveNoTerminal(): void {
  try {
    window.sessionStorage.setItem(NO_TERMINAL_KEY, "1");
  } catch {
    // Best-effort - this screen still hides the option until it unmounts.
  }
}

export interface TerminalIntent {
  intent: PaymentIntentView | null;
  /** False once the server said this till has no card terminal (issue #407). */
  available: boolean;
  busy: boolean;
  error: string | null;
  send: (amountMinor: number) => void;
  cancel: () => void;
  dismiss: () => void;
  /** The outlet's Stripe readers - empty means the simulated terminal (today's flow). */
  readers: CardReaderView[];
  /** True until the reader list has loaded or failed - a card send waits for it (restiq-web#468). */
  readersLoading: boolean;
  readerId: string | null;
  selectReader: (readerId: string) => void;
  /** The intent is a test payment (simulated reader or fake terminal) - show the Simulate buttons (restiq-web#468). */
  sandbox: boolean;
  simulate: (outcome: "approve" | "decline") => void;
  /** restiq-backend#340: card payments open on guests' phones, which hold this bill. Kept current while there are any. */
  guestPayments: GuestPaymentHold[];
  /** Asks the server what this bill is waiting on; true when something is (it is then on screen). */
  recheckWaiting: () => Promise<boolean>;
}

const GUEST_PAYMENT_POLL_MS = 5_000;

/**
 * `outletId` (restiq-web#343, PE-22/CU-13): lets the hook find a card payment
 * already waiting on the terminal for this bill - after a reload, or when a
 * send is refused because one is already waiting - so the waiting state with
 * its Cancel comes back instead of a dead end.
 */
export function useTerminalIntent(billId: string | null, onSettled: () => void, outletId?: string, onGuestPaymentEnded?: () => void): TerminalIntent {
  const [intent, setIntent] = useState<PaymentIntentView | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [available, setAvailable] = useState(() => !readNoTerminal());
  const [readers, setReaders] = useState<CardReaderView[]>([]);
  const [readerId, setReaderId] = useState<string | null>(null);
  // restiq-web#468: the outlet whose reader list has landed (or failed) - until then a send would go to "no reader".
  const [readersFor, setReadersFor] = useState<string | null>(null);
  const readersLoading = Boolean(outletId) && readersFor !== outletId;
  const [simulateRefused, setSimulateRefused] = useState(false);
  const settledFor = useRef<string | null>(null);
  // Latest callback without re-arming the effects below on every render.
  const onSettledRef = useRef(onSettled);
  const onGuestPaymentEndedRef = useRef(onGuestPaymentEnded);
  useEffect(() => {
    onSettledRef.current = onSettled;
    onGuestPaymentEndedRef.current = onGuestPaymentEnded;
  });

  const [guestPayments, setGuestPayments] = useState<GuestPaymentHold[]>([]);
  const guestPaymentsRef = useRef<GuestPaymentHold[]>([]);
  // One that is gone was paid, cancelled or ran out - the caller re-reads the bill to see which.
  function landGuestPayments(next: GuestPaymentHold[]) {
    const ended = guestPaymentsRef.current.some((known) => !next.some((payment) => payment.id === known.id));
    guestPaymentsRef.current = next;
    setGuestPayments(next);
    if (ended) onGuestPaymentEndedRef.current?.();
  }

  // Poll while the intent is still open. Keyed on the intent id so a retry
  // (a new intent) restarts the loop; a terminal status ends it.
  const intentId = intent?.id ?? null;
  const active = isActiveIntent(intent);
  useEffect(() => {
    if (!intentId || !active) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const startedAt = Date.now();

    function poll() {
      getPaymentIntent(intentId as string)
        .then((next) => {
          if (cancelled) return;
          setIntent((current) => mergeIntentPoll(current, next));
          if (!isActiveIntent(next)) return;
          timer = setTimeout(poll, nextIntentPollMs(Date.now() - startedAt));
        })
        .catch(() => {
          if (cancelled) return;
          timer = setTimeout(poll, nextIntentPollMs(Date.now() - startedAt));
        });
    }

    poll();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [intentId, active]);

  // A payment already waiting for this bill: the per-bill read (#286) also finds Stripe reader
  // payments, which never sit in the terminal queue; an older API without it falls back to the queue.
  function adoptWaitingIntent(): Promise<boolean> {
    if (!billId) return Promise.resolve(false);
    const adopt = (waiting: PaymentIntentView | null | undefined): boolean => {
      if (waiting && isActiveIntent(waiting)) setIntent(waiting);
      return Boolean(waiting && isActiveIntent(waiting));
    };
    return getActiveBillIntent(billId).then(
      ({ intent: waiting, guestPayments: guests = [] }) => {
        landGuestPayments(guests);
        return adopt(waiting) || guests.length > 0;
      },
      () =>
        outletId
          ? listPendingPaymentIntents(outletId).then(
              (pending) => adopt(pending.find((candidate) => candidate.billId === billId && isActiveIntent(candidate))),
              () => false,
            )
          : false,
    );
  }

  // Readers for this outlet; any failure leaves the list empty (the simulated terminal).
  useEffect(() => {
    if (!outletId) return;
    let cancelled = false;
    listCardReaders(outletId)
      .then(({ readers: loaded }) => {
        if (cancelled) return;
        setReaders(loaded);
        setReaderId(defaultReaderId(loaded, readRememberedReader(outletId)));
      })
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setReadersFor(outletId);
      });
    return () => {
      cancelled = true;
    };
  }, [outletId]);

  // A payment already waiting for this bill (e.g. before a reload) shows again.
  useEffect(() => {
    void adoptWaitingIntent();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [billId, outletId]);

  const guestPaying = guestPayments.length > 0;
  useEffect(() => {
    if (!billId || !guestPaying) return;
    let cancelled = false;
    const timer = setInterval(() => {
      getActiveBillIntent(billId).then(
        ({ guestPayments: guests = [] }) => {
          if (!cancelled) landGuestPayments(guests);
        },
        () => undefined,
      );
    }, GUEST_PAYMENT_POLL_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [billId, guestPaying]);

  // Tell the caller exactly once per intent that money landed.
  useEffect(() => {
    if (intent?.status !== "succeeded" || settledFor.current === intent.id) return;
    settledFor.current = intent.id;
    onSettledRef.current();
  }, [intent]);

  function send(amountMinor: number) {
    // restiq-web#468: the keypad disables Send until the list lands; this guards any other caller.
    if (!billId || readersLoading) return;
    setBusy(true);
    setError(null);
    createPaymentIntent(billId, {
      rail: "card_terminal",
      amountMinor,
      clientKey: crypto.randomUUID(),
      ...(readers.length > 0 && readerId ? { readerId } : {}),
    })
      .then(setIntent)
      .catch(async (cause: unknown) => {
        if (cause instanceof PosApiError && (cause.code === "intent_active" || cause.code === "payment_pending") && (await adoptWaitingIntent())) return;
        if (cause instanceof PosApiError && cause.code === "no_terminal") {
          saveNoTerminal();
          setAvailable(false);
        }
        setError(cause instanceof PosApiError ? cause.message : "Couldn't reach the card terminal. Choose another way to pay, or try again.");
      })
      .finally(() => setBusy(false));
  }

  function cancel() {
    if (!intent) return;
    setBusy(true);
    cancelPaymentIntent(intent.id)
      .then((next) => setIntent((current) => mergeIntentPoll(current, next)))
      .catch((cause: unknown) => setError(cause instanceof PosApiError ? cause.message : "Couldn't cancel the terminal request."))
      .finally(() => setBusy(false));
  }

  function dismiss() {
    setIntent(null);
    setError(null);
  }

  function selectReader(next: string) {
    setReaderId(next);
    if (outletId) rememberReader(outletId, next);
  }

  function simulate(outcome: "approve" | "decline") {
    if (!intent) return;
    setBusy(true);
    setError(null);
    simulatePaymentIntent(intent.id, outcome === "approve" ? "success" : "failure")
      .then((next) => setIntent((current) => mergeIntentPoll(current, next)))
      .catch((cause: unknown) => {
        if (cause instanceof PosApiError && cause.status === 404) setSimulateRefused(true);
        else setError(cause instanceof PosApiError ? cause.message : "Couldn't reach the card reader.");
      })
      .finally(() => setBusy(false));
  }

  // Readers stand in for the simulated terminal, so a past `no_terminal` doesn't hide them.
  const sandbox = !simulateRefused && intent !== null && showSimulateControls(intent, readers);
  return { intent, available: available || readers.length > 0, busy, error, send, cancel, dismiss, readers, readersLoading, readerId, selectReader, sandbox, simulate, guestPayments, recheckWaiting: adoptWaitingIntent };
}
