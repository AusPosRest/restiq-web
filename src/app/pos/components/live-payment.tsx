"use client";

// restiq-web#594: a refund always goes back in the Stripe world the payment was taken in, so a payment taken
// while Live sends real money even when the restaurant is in Test mode now. These say so.
import { useEffect, useState } from "react";
import { posApi } from "../api";

export const LIVE_REFUND_WARNING = "Live payment - this refunds real money";

/**
 * True when live payments must be marked: `hasLive` (one is on screen) and the restaurant is not known to be Live.
 * A failed read marks them too - the words are true either way, and a missing warning costs money.
 */
export function useMarkLivePayments(hasLive: boolean): boolean {
  const [notLive, setNotLive] = useState(false);
  useEffect(() => {
    if (!hasLive) return;
    let cancelled = false;
    posApi<{ testMode?: boolean }>("tenant")
      .then(
        (tenant) => tenant.testMode !== false,
        () => true,
      )
      .then((value) => {
        if (!cancelled) setNotLive(value);
      });
    return () => {
      cancelled = true;
    };
  }, [hasLive]);
  return hasLive && notLive;
}

export function LivePaymentTag({ testId }: Readonly<{ testId: string }>) {
  return (
    <span data-testid={testId} className="inline-flex shrink-0 items-center rounded-[6px] border border-status-alert px-2 py-0.5 text-xs font-bold text-status-alert">
      Live payment - real refund
    </span>
  );
}
