// Stripe smart readers on the card-terminal tender (restiq-web#429) - the
// pure decisions: which reader is picked, whether it can take a payment, what
// the waiting / failed panel says, and when the sandbox simulate buttons show.
// No readers means none of this applies and the simulated terminal runs as before.
import { isActiveIntent, type PaymentIntentView } from "@/lib/payment-intent";
import type { CardReaderView } from "../../../api";

/** `unknown` (Stripe didn't say) is still offered - a known-offline reader, or one already taking another payment (restiq-web#469), is refused. */
export function isReaderAvailable(reader: Pick<CardReaderView, "status" | "busy">): boolean {
  return reader.status !== "offline" && !reader.busy;
}

/** Why the picker greys a reader out. */
export function readerUnavailableText(reader: Pick<CardReaderView, "status" | "busy">): string {
  return reader.status === "offline" ? "offline" : "In use";
}

/** The remembered reader if it is still here and not offline, else the first available one; null when none can take a payment. */
export function defaultReaderId(readers: readonly CardReaderView[], rememberedId: string | null): string | null {
  const remembered = readers.find((reader) => reader.id === rememberedId);
  if (remembered && isReaderAvailable(remembered)) return remembered.id;
  return readers.find(isReaderAvailable)?.id ?? null;
}

/** The send button needs a chosen reader that is not offline. */
export function canSendToReader(readers: readonly CardReaderView[], readerId: string | null): boolean {
  const reader = readers.find((candidate) => candidate.id === readerId);
  return reader !== undefined && isReaderAvailable(reader);
}

export function readerWaitingText(readerLabel: string | null | undefined): string {
  return `Tap, insert or swipe on ${readerLabel || "the card reader"}`;
}

/** Stripe's own words for a failed reader payment; null for anything else (the status label already says it). */
export function readerFailureText(intent: Pick<PaymentIntentView, "provider" | "status" | "failureReason">): string | null {
  if (intent.provider !== "stripe" || intent.status !== "failed") return null;
  return intent.failureReason || "The card reader couldn't take this payment.";
}

/**
 * Test-payment controls (restiq-web#468): only while waiting, and only on a simulated Stripe reader or
 * the built-in fake terminal (Test-mode tenants only) - never a real reader. Its reader is looked up in
 * `readers`, so they stay hidden until the list has loaded.
 */
export function showSimulateControls(intent: PaymentIntentView, readers: readonly CardReaderView[]): boolean {
  if (!isActiveIntent(intent)) return false;
  if (intent.readerId) return readers.some((reader) => reader.id === intent.readerId && reader.simulated);
  return intent.provider === "simulated";
}

const LAST_READER_KEY = "pos:card-reader:";

/** Last reader this device used at the outlet - best effort, storage may be unavailable. */
export function readRememberedReader(outletId: string): string | null {
  try {
    return window.localStorage.getItem(LAST_READER_KEY + outletId);
  } catch {
    return null;
  }
}

export function rememberReader(outletId: string, readerId: string): void {
  try {
    window.localStorage.setItem(LAST_READER_KEY + outletId, readerId);
  } catch {
    // Best-effort - the picker still holds the choice for this screen.
  }
}
