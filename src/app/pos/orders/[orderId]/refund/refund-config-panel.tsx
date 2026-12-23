"use client";

// The P10 mock's right-hand "Refund Configuration" panel: pick items/qty to
// refund from the finalised bill, a mandatory reason (via the reused
// ManagerPinDialog - see refund-state.ts's file header for why there is no
// plain-reason path here, unlike CAP-7's discount), and optional manager
// notes. "Process refund" only opens the gate - createRefund() is only ever
// called from ManagerPinDialog's onApprove, so there is no code path that
// issues a refund without a valid PIN + reason.
//
// restiq-web#353: "Refund to" asks how the money went back (cash / card /
// UPI / external), defaulting to how the bill was paid; shift close only
// takes cash refunds out of the drawer. `RefundBillDto` has a single
// required `reason: string`, not a
// `reasonCode` + separate `notes` pair - composed here from the reused
// ManagerPinDialog's picked reason label plus any free-text notes. The call
// itself now targets `billId` (the real endpoint is `POST
// bills/:id/refund`), not `orderId`.
//
// restiq-web#474: "Custom amount" beside "By item" - a goodwill amount keyed on
// the shift keypad (whole units + decimals), capped at what earlier credit
// notes left, sent as `amountMinor` instead of `lines` (restiq-backend#330).
import { useState } from "react";
import { Minus, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { createRefund, PosApiError, type InvoiceView } from "../../../api";
import { AmountKeypad } from "../../../(shell)/shift/amount-keypad";
import { appendEntryKey, entryToMinor, formatMinor } from "../../../(shell)/shift/shift-state";
import { usePosLoad } from "../../../use-pos-load";
import { ManagerPinDialog, type ManagerApprovalResult, type ManagerPinDialogReasonCode } from "../../../components/manager-pin-dialog";
import { LIVE_REFUND_WARNING, useMarkLivePayments } from "../../../components/live-payment";
import type { OrderLineView } from "../order-taking-state";
import type { BillView } from "../settle/bill-state";
import {
  refundChoices,
  computeRefundTotals,
  defaultRefundChoice,
  refundMethodFor,
  hasRefundSelection,
  setLineQuantity,
  toRefundLineInputs,
  toggleLineSelected,
  type CreditNoteView,
  type RefundChoice,
  type RefundSelection,
} from "./refund-state";

// Also offered by the Payments screen's refund-owed action (restiq-web#468) - one set of refund reasons.
export const REFUND_REASON_OPTIONS: ManagerPinDialogReasonCode[] = [
  { value: "customer-complaint", label: "Customer complaint" },
  { value: "order-error", label: "Order entry error" },
  { value: "quality-issue", label: "Quality issue" },
  { value: "duplicate-charge", label: "Duplicate charge" },
  { value: "other", label: "Other" },
];

export interface RefundConfigPanelProps {
  billId: string;
  lines: OrderLineView[];
  /** The finalized bill: the refund defaults to how it was paid, and the preview is pro-rated by its discount. */
  bill: BillView;
  currency: string;
  onRefunded: (creditNote: CreditNoteView) => void;
}

type RefundMode = "items" | "amount";
const REFUND_MODES: { value: RefundMode; label: string }[] = [
  { value: "items", label: "By item" },
  { value: "amount", label: "Custom amount" },
];

export function RefundConfigPanel({ billId, lines, bill, currency, onRefunded }: Readonly<RefundConfigPanelProps>) {
  const [selection, setSelection] = useState<RefundSelection>({});
  const [choice, setChoice] = useState<RefundChoice>(() => defaultRefundChoice(bill.tenders));
  const [notes, setNotes] = useState("");
  const [pinDialogOpen, setPinDialogOpen] = useState(false);
  const [mode, setMode] = useState<RefundMode>("items");
  const [amountEntry, setAmountEntry] = useState("");
  // restiq-web#474: BillView carries no refunds; the invoice lists the earlier credit notes (money back, tax included).
  const invoiceLoad = usePosLoad<InvoiceView>(`bills/${billId}/invoice`);

  // restiq-web#594: only a refund to the card goes back through Stripe, to the payments taken there.
  const markLive = useMarkLivePayments(bill.tenders.some((tender) => tender.livemode === true));
  const liveWarning = markLive && choice === "card" ? LIVE_REFUND_WARNING : undefined;

  const totals = computeRefundTotals(lines, selection, bill);
  const amountMinor = entryToMinor(amountEntry);
  // The server caps it anyway (400 over_refund), so an invoice that won't load falls back to the bill total.
  const refundedMinor = (invoiceLoad.data?.creditNotes ?? []).reduce((sum, note) => sum + note.amountMinor, 0);
  const leftMinor = invoiceLoad.loading ? null : bill.totalMinor - refundedMinor;
  const overLeft = leftMinor !== null && amountMinor > leftMinor;
  // restiq-web#560: credit notes on the invoice carry only amounts, not per-line quantities, so "By item" checks the total against what is left.
  const itemsOverLeft = leftMinor !== null && totals.totalMinor > leftMinor;
  const canSubmit = mode === "items" ? hasRefundSelection(selection) && !itemsOverLeft : leftMinor !== null && amountMinor > 0 && !overLeft;

  async function handleApprove(pin: string, reasonCode: string): Promise<ManagerApprovalResult> {
    const label = REFUND_REASON_OPTIONS.find((option) => option.value === reasonCode)?.label ?? reasonCode;
    const reason = notes.trim() ? `${label}: ${notes.trim()}` : label;
    try {
      const creditNote = await createRefund(billId, {
        ...(mode === "items" ? { lines: toRefundLineInputs(selection) } : { amountMinor }),
        reason,
        managerPin: pin,
        method: refundMethodFor(choice, bill.tenders),
      });
      onRefunded(creditNote);
      return { ok: true };
    } catch (error) {
      return { ok: false, error: error instanceof PosApiError ? error.message : "Couldn't process the refund." };
    }
  }

  return (
    <section data-testid="refund-config-panel" className="flex w-full shrink-0 flex-col gap-4 p-4 md:w-96 md:overflow-y-auto">
      <div>
        <h2 className="font-headline text-lg font-semibold text-foreground">Refund configuration</h2>
        <p className="text-sm text-muted-foreground">{mode === "items" ? "Select items from the left to build the refund." : "Key the amount to give back, tax included."}</p>
      </div>

      <div role="group" aria-label="Refund by" className="grid grid-cols-2 gap-2">
        {REFUND_MODES.map((option) => (
          <button
            key={option.value}
            type="button"
            data-testid={`refund-mode-${option.value}`}
            aria-pressed={mode === option.value}
            onClick={() => setMode(option.value)}
            className={`rounded-lg border px-3 py-3 text-sm font-semibold transition-colors ${
              mode === option.value ? "border-primary bg-primary text-primary-foreground" : "border-border text-foreground hover:bg-accent"
            }`}
          >
            {option.label}
          </button>
        ))}
      </div>

      {mode === "amount" ? (
        <div className="flex flex-col items-center gap-2">
          <AmountKeypad
            testId="refund-amount-keypad"
            digits={amountEntry}
            currency={currency}
            onDigit={(digit) => setAmountEntry((current) => appendEntryKey(current, digit))}
            onDecimal={() => setAmountEntry((current) => appendEntryKey(current, "."))}
            onBackspace={() => setAmountEntry((current) => current.slice(0, -1))}
            onClear={() => setAmountEntry("")}
          />
          <p data-testid="refund-amount-left" className="text-sm text-muted-foreground">
            {leftMinor === null ? "Checking what is left to refund…" : `${formatMinor(leftMinor, currency)} left to refund on this bill`}
          </p>
          {overLeft && (
            <p role="alert" data-testid="refund-amount-over" className="text-sm font-semibold text-status-alert">
              That is more than the {formatMinor(leftMinor, currency)} left to refund.
            </p>
          )}
        </div>
      ) : (
        <>
          {refundedMinor > 0 && leftMinor !== null && (
            <p data-testid="refund-items-already-refunded" className="rounded-lg border border-border/60 bg-muted p-3 text-sm text-foreground">
              Part of this bill was already refunded ({formatMinor(refundedMinor, currency)}). Left to refund: {formatMinor(leftMinor, currency)}.
            </p>
          )}
          <ul data-testid="refund-line-list" className="flex flex-col gap-2">
            {lines.map((line) => {
              const selectedQty = selection[line.id] ?? 0;
              const selected = selectedQty > 0;
              return (
                <li key={line.id} data-testid={`refund-line-${line.id}`} className="flex items-center gap-3 rounded-lg border border-border/60 p-3">
                  {/* The whole row text is the tap target, not just the 16px box (restiq-web#507). */}
                  <label className="flex min-h-11 flex-1 cursor-pointer items-center gap-3">
                    <input
                      type="checkbox"
                      data-testid={`refund-line-select-${line.id}`}
                      aria-label={`Select ${line.itemName} for refund`}
                      checked={selected}
                      onChange={(event) => setSelection((current) => toggleLineSelected(current, line, event.target.checked))}
                      className="size-4"
                    />
                    <div className="flex-1">
                      <p className="text-sm font-medium text-foreground">{line.itemName}</p>
                      <p className="text-xs text-muted-foreground">{formatMinor(line.unitPriceMinor, currency)} each</p>
                    </div>
                  </label>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      data-testid={`refund-line-decrement-${line.id}`}
                      aria-label={`Decrease refund quantity for ${line.itemName}`}
                      disabled={!selected || selectedQty <= 1}
                      onClick={() => setSelection((current) => setLineQuantity(current, line, selectedQty - 1))}
                      className="flex size-10 items-center justify-center rounded-md border border-border disabled:pointer-events-none disabled:opacity-40"
                    >
                      <Minus className="size-3.5" aria-hidden="true" />
                    </button>
                    <span data-testid={`refund-line-qty-${line.id}`} className="w-6 text-center text-sm font-semibold tabular-nums">
                      {selected ? selectedQty : line.quantity}
                    </span>
                    <button
                      type="button"
                      data-testid={`refund-line-increment-${line.id}`}
                      aria-label={`Increase refund quantity for ${line.itemName}`}
                      disabled={!selected || selectedQty >= line.quantity}
                      onClick={() => setSelection((current) => setLineQuantity(current, line, selectedQty + 1))}
                      className="flex size-10 items-center justify-center rounded-md border border-border disabled:pointer-events-none disabled:opacity-40"
                    >
                      <Plus className="size-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>

          <dl data-testid="refund-totals" className="flex flex-col gap-1.5 rounded-lg border border-border/60 bg-card p-4 text-sm">
            <Row label="Refund subtotal" value={formatMinor(totals.subtotalMinor, currency)} />
            <Row label="Tax reversal" value={formatMinor(totals.taxReversalMinor, currency)} />
            <div className="mt-1 flex items-center justify-between border-t border-border/60 pt-2">
              <dt className="font-label text-sm font-semibold uppercase tracking-wider text-foreground">Total refund value</dt>
              <dd data-testid="refund-total-value" className="tabular-nums text-lg font-bold text-primary">
                {formatMinor(totals.totalMinor, currency)}
              </dd>
            </div>
          </dl>
          {itemsOverLeft && (
            <p role="alert" data-testid="refund-items-over" className="text-sm font-semibold text-status-alert">
              This is more than is left to refund.
            </p>
          )}
        </>
      )}

      <fieldset data-testid="refund-method">
        <legend className="font-label mb-1.5 block text-xs font-semibold uppercase tracking-wider text-muted-foreground">Refund to</legend>
        <div className="flex flex-wrap gap-4 text-sm">
          {refundChoices(currency).map((option) => (
            <label key={option.value} className="flex items-center gap-1.5">
              <input
                type="radio"
                name="refund-method"
                value={option.value}
                data-testid={`refund-method-${option.value}`}
                checked={choice === option.value}
                onChange={() => setChoice(option.value)}
                className="accent-primary"
              />
              {option.label}
            </label>
          ))}
        </div>
        {liveWarning && (
          <p role="status" data-testid="refund-live-warning" className="mt-2 rounded-lg border border-status-alert px-3 py-2 text-sm font-bold text-status-alert">
            {liveWarning}
          </p>
        )}
      </fieldset>

      <div>
        <label htmlFor="refund-notes" className="font-label mb-1.5 block text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Manager notes
        </label>
        <textarea
          id="refund-notes"
          data-testid="refund-notes"
          rows={3}
          value={notes}
          maxLength={500}
          placeholder="Add specific details regarding the refund"
          onChange={(event) => setNotes(event.target.value)}
          className="w-full rounded-lg border border-border bg-input px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
      </div>

      <div className="mt-auto flex justify-end gap-2 border-t border-border/60 pt-4">
        <Button
          size="lg"
          variant="destructive"
          data-testid="process-refund"
          disabled={!canSubmit}
          onClick={() => setPinDialogOpen(true)}
        >
          Process refund
        </Button>
      </div>

      <ManagerPinDialog
        open={pinDialogOpen}
        onOpenChange={setPinDialogOpen}
        actionTitle="Refund"
        summary={`Refund ${formatMinor(mode === "items" ? totals.totalMinor : amountMinor, currency)} to ${refundChoices(currency).find((option) => option.value === choice)?.label ?? choice}`}
        warning={liveWarning}
        reasonCodeOptions={REFUND_REASON_OPTIONS}
        onApprove={handleApprove}
      />
    </section>
  );
}

function Row({ label, value }: Readonly<{ label: string; value: string }>) {
  return (
    <div className="flex items-center justify-between gap-4">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="tabular-nums text-foreground">{value}</dd>
    </div>
  );
}
