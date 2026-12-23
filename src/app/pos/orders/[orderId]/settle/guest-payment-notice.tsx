"use client";

// restiq-backend#340: a guest opened card payment on their phone, so the bill can't close until they finish, it
// runs out (15 min) or a manager cancels it. Says who and since when; the cancel is confirmed with a manager PIN,
// so it works from the cashier's till with the bill still on screen.
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { DATE_LOCALE } from "@/lib/datetime";
import { cancelGuestPayment, PosApiError, type GuestPaymentHold } from "../../../api";
import { formatMinor } from "../../../(shell)/shift/shift-state";
import { ManagerPinDialog, type ManagerApprovalResult } from "../../../components/manager-pin-dialog";

const REASONS = [
  { value: "guest-left", label: "Guest left without paying on the phone" },
  { value: "other-method", label: "Guest is paying another way" },
  { value: "other", label: "Other" },
];

export interface GuestPaymentNoticeProps {
  payments: GuestPaymentHold[];
  currency: string;
  /** The payment is over: cancelled (null), or it had already gone through (the server's words). */
  onEnded: (message: string | null) => void;
}

export function GuestPaymentNotice({ payments, currency, onEnded }: Readonly<GuestPaymentNoticeProps>) {
  const [cancelling, setCancelling] = useState<GuestPaymentHold | null>(null);

  async function approve(pin: string, reasonCode: string): Promise<ManagerApprovalResult> {
    if (!cancelling) return { ok: false, error: "Choose a payment to cancel." };
    try {
      await cancelGuestPayment(cancelling.id, { managerPin: pin, reason: REASONS.find((r) => r.value === reasonCode)?.label ?? reasonCode });
      onEnded(null);
      return { ok: true };
    } catch (error) {
      if (error instanceof PosApiError && error.code === "already_succeeded") {
        onEnded(error.message);
        return { ok: true };
      }
      // Wrong PIN, Stripe unreachable, card mid-charge: nothing changed, the dialog says why.
      return { ok: false, error: error instanceof PosApiError ? error.message : "Couldn't cancel this payment. Check the connection and try again." };
    }
  }

  return (
    <>
      {payments.length > 0 && (
        <div role="status" data-testid="guest-payment-notice" className="mb-3 rounded-lg border border-status-warning/60 px-4 py-3 text-sm text-foreground">
          <ul className="flex flex-col gap-3">
            {payments.map((payment) => (
              <li key={payment.id} data-testid={`guest-payment-${payment.id}`} className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold">
                  {payment.guestName ?? "A guest"} is paying {formatMinor(payment.amountMinor, currency)} by card on their phone (started {startedAt(payment)}).
                </p>
                <Button variant="outline" data-testid={`guest-payment-cancel-${payment.id}`} onClick={() => setCancelling(payment)}>
                  Cancel that payment
                </Button>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-muted-foreground">The bill can&apos;t close until they finish. If they have left, a manager can cancel it.</p>
        </div>
      )}
      <ManagerPinDialog
        open={cancelling !== null}
        onOpenChange={(open) => {
          if (!open) setCancelling(null);
        }}
        actionTitle="Cancel phone payment"
        summary={cancelling ? `Cancel the ${formatMinor(cancelling.amountMinor, currency)} card payment ${cancelling.guestName ?? "a guest"} started at ${startedAt(cancelling)}. Their card is not charged.` : undefined}
        reasonCodeOptions={REASONS}
        onApprove={approve}
      />
    </>
  );
}

function startedAt(payment: GuestPaymentHold): string {
  return new Date(payment.startedAt).toLocaleTimeString(DATE_LOCALE, { hour: "2-digit", minute: "2-digit" });
}
