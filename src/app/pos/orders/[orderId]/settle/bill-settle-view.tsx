"use client";

// P8 Bill & Settle (CAP-7, story 8). Reached from order-panel.tsx's "Pay"
// button (restiq-web#469; it said "Settle" before).
//
// RECONCILED (2026-09-02, restiq-web#98) against the real, merged
// restiq-backend `src/pos/bills/*` (see bill-state.ts's file header for the
// full reasoning). What changed about this screen specifically:
//  - the Bill is created-or-fetched (`fetchOrCreateBill`), not GET-and-render
//    via usePosLoad - there is no GET keyed by orderId.
//  - a Bill carries no order lines/currency of its own, so this screen also
//    loads the real Order (for its lines) and the Menu (for currency + item
//    names, same as order-taking-view.tsx) and passes both to BillSummary.
//  - discount and every tender accumulate locally (`pendingDiscount`/
//    `pendingTenders`) and are only ever sent together, in the one Finalize
//    call - AD-14's "no mutation UI after finalization" rule still holds,
//    it's just that "mutation" now means "local state" until that one call.
//
// restiq-web#469: no Finalise button. The bill closes itself the moment what
// is recorded covers the total - but only as the direct result of a tender
// added or a card payment succeeding on this screen (finalizeIfCovered), never
// on mount: a bill opened already covered (a card payment landed before a
// reload) and a failed close both get a "Close bill" button instead.
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { PrintBillButton } from "../../../bills/print-bill-button";
import {
  fetchOrCreateBill,
  finalizeBill,
  getBill,
  PosApiError,
  type PendingDiscount,
  type PendingTender,
  type PostableTenderMethod,
} from "../../../api";
import { LoadErrorPanel, Skeleton } from "../../../data-states";
import { usePosLoad } from "../../../use-pos-load";
import { orderOriginLabel, toOrderView, type PosMenuView, type RawOrder } from "../order-taking-state";
import { BillSummary } from "./bill-summary";
import { formatMinor } from "../../../(shell)/shift/shift-state";
import { TenderKeypad } from "./tender-keypad";
import { DiscountDialog } from "./discount-dialog";
import { billTotalMinor, isBillReadOnly, type BillView } from "./bill-state";
import { canFinalizeWithElectronic, capturedElectronicMinor, cashChangeMinor, isElectronicMethod, remainingToTenderMinor, tendersForFinalize } from "./electronic-tender-state";
import { GuestPaymentNotice } from "./guest-payment-notice";
import { TerminalIntentPanel } from "./terminal-intent-panel";
import { useTerminalIntent } from "./use-terminal-intent";
import { openDrawerForTenders } from "@/lib/desktop";
import { useShiftOpen } from "../../../(shell)/shift/use-shift-open";
import { ManagerPinDialog } from "../../../components/manager-pin-dialog";

// restiq-web#529: the codes finalize answers when the discount's manager PIN is wrong or missing.
const DISCOUNT_PIN_ERROR_CODES = new Set(["invalid_credentials", "manager_pin_required"]);

interface BillLanded {
  attempt: number;
  bill: BillView | null;
  failed: boolean;
  /** The server's own words when it refused (SE-23: e.g. whose order this is), else null. */
  message: string | null;
}

/** Same "landed keyed by attempt" shape use-pos-load.ts's hook uses - `fetchOrCreateBill` is a POST, not a GET, so it can't just reuse that hook directly, but retry/loading derive the same way (no synchronous setState in the effect body). */
function useBill(orderId: string) {
  const [attempt, setAttempt] = useState(0);
  const [landed, setLanded] = useState<BillLanded | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchOrCreateBill(orderId)
      .then((value) => {
        if (!cancelled) setLanded({ attempt, bill: value, failed: false, message: null });
      })
      .catch((error: unknown) => {
        const message = error instanceof PosApiError && error.status >= 400 && error.status < 500 ? error.message : null;
        if (!cancelled) setLanded({ attempt, bill: null, failed: true, message });
      });
    return () => {
      cancelled = true;
    };
  }, [orderId, attempt]);

  const current = landed !== null && landed.attempt === attempt ? landed : null;
  return {
    loading: current === null,
    failed: current?.failed ?? false,
    bill: current?.bill ?? null,
    message: current?.message ?? null,
    retry: () => setAttempt((n) => n + 1),
  };
}

export function BillSettleView({ orderId }: Readonly<{ orderId: string }>) {
  const menuLoad = usePosLoad<PosMenuView>("menu");
  const orderLoad = usePosLoad<RawOrder>(`orders/${orderId}`);
  const billLoad = useBill(orderId);

  if (menuLoad.loading || orderLoad.loading || billLoad.loading) return <LoadingShell />;
  if (billLoad.failed || !billLoad.bill) {
    return <LoadErrorPanel testId="bill-settle-error" message={billLoad.message ?? "Couldn't load this bill."} onRetry={billLoad.retry} />;
  }
  if (menuLoad.failed || !menuLoad.data || orderLoad.failed || !orderLoad.data) {
    return (
      <LoadErrorPanel
        testId="bill-settle-error"
        message="Couldn't load this bill."
        onRetry={() => {
          menuLoad.retry();
          orderLoad.retry();
        }}
      />
    );
  }
  return <BillSettleLoaded orderId={orderId} initialBill={billLoad.bill} menu={menuLoad.data} rawOrder={orderLoad.data} />;
}

function BillSettleLoaded({
  orderId,
  initialBill,
  menu,
  rawOrder,
}: Readonly<{ orderId: string; initialBill: BillView; menu: PosMenuView; rawOrder: RawOrder }>) {
  const [bill, setBill] = useState(initialBill);
  const shiftOpen = useShiftOpen(rawOrder.outletId);
  const [discountDialogOpen, setDiscountDialogOpen] = useState(false);
  const [pendingDiscount, setPendingDiscount] = useState<PendingDiscount | null>(null);
  const [pendingTenders, setPendingTenders] = useState<PendingTender[]>([]);
  const [finalizeBusy, setFinalizeBusy] = useState(false);
  const [finalizeError, setFinalizeError] = useState<string | null>(null);
  // restiq-web#529: the discount's PIN is only checked at close; when it is refused the cashier can
  // re-enter it or drop the discount (the total only goes up, so that is safe after money is taken).
  const [discountPinRejected, setDiscountPinRejected] = useState(false);
  const [reenterPinOpen, setReenterPinOpen] = useState(false);
  const [changeGiven, setChangeGiven] = useState(0);
  // Guards the automatic close against a second fire while one is in flight (restiq-web#469).
  const finalizing = useRef(false);
  // restiq-web#498: while the bill re-reads after an approval, nothing that takes money is shown,
  // and a failed re-read says the card went through instead of showing the old amount due.
  const [approvalRefresh, setApprovalRefresh] = useState<"idle" | "loading" | "failed">("idle");

  function refreshAfterApproval() {
    setApprovalRefresh("loading");
    getBill(bill.id)
      .then((fresh) => {
        setBill(fresh);
        setApprovalRefresh("idle");
        finalizeIfCovered(fresh, pendingTenders, []);
      })
      .catch(() => setApprovalRefresh("failed"));
  }

  // restiq-backend#340: a guest's phone payment ended (paid, cancelled or ran out) - what is due may have changed.
  // Never closes the bill by itself: nobody at this till just took money (restiq-web#469).
  function refreshAfterGuestPayment() {
    getBill(bill.id)
      .then((fresh) => setBill((current) => (isBillReadOnly(current) ? current : fresh)))
      .catch(() => setFinalizeError("A guest's phone payment ended, but the bill could not be updated. Reopen this bill before taking money."));
  }

  // Card terminal (issue #188): once the terminal approves, the tender is
  // already on the server - re-read the bill rather than inventing it here.
  // That approval is one of the two events that may close the bill (restiq-web#469).
  const terminal = useTerminalIntent(
    bill.id,
    () => refreshAfterApproval(),
    rawOrder.outletId,
    refreshAfterGuestPayment,
  );

  const order = toOrderView(rawOrder, menu);
  const readOnly = isBillReadOnly(bill);
  const totalMinor = billTotalMinor(bill, pendingDiscount?.amountMinor ?? 0);
  const remainingMinor = remainingToTenderMinor(totalMinor, bill, pendingTenders);
  const intents = terminal.intent ? [terminal.intent] : [];

  const coveredNow = canFinalizeWithElectronic(bill, totalMinor, pendingTenders, intents, menu.currency);
  // restiq-web#469: discount only before any money is taken, so a card amount already sent can't end up over the total.
  const moneyTaken = pendingTenders.length > 0 || capturedElectronicMinor(bill) > 0 || terminal.intent !== null;

  function handleAddTender(method: PostableTenderMethod, amountMinor: number, reference?: string) {
    const next = [...pendingTenders, { method, amountMinor, ...(reference ? { reference } : {}) }];
    setPendingTenders(next);
    finalizeIfCovered(bill, next, intents);
  }

  function handleRemoveTender(index: number) {
    setPendingTenders((current) => current.filter((_, i) => i !== index));
  }

  function finalizeIfCovered(current: BillView, tenders: PendingTender[], activeIntents: typeof intents) {
    const total = billTotalMinor(current, pendingDiscount?.amountMinor ?? 0);
    if (canFinalizeWithElectronic(current, total, tenders, activeIntents, menu.currency)) handleFinalize(current, tenders);
  }

  // restiq-web#544: one way to drop the discount (and the manager PIN held with it), from the dialog or the refused-PIN panel.
  function removeDiscount() {
    setPendingDiscount(null);
    setDiscountPinRejected(false);
  }

  function handleFinalize(current: BillView = bill, tenders: PendingTender[] = pendingTenders, discount: PendingDiscount | null = pendingDiscount) {
    if (finalizing.current) return;
    finalizing.current = true;
    const total = billTotalMinor(current, discount?.amountMinor ?? 0);
    const change = cashChangeMinor(total, current, tenders, menu.currency);
    setFinalizeBusy(true);
    setFinalizeError(null);
    setDiscountPinRejected(false);
    finalizeBill(current.id, {
      discountMinor: discount?.amountMinor,
      discountReason: discount?.reason,
      managerPin: discount?.managerPin,
      tenders: tendersForFinalize(total, current, tenders, menu.currency),
    })
      .then((finalised) => {
        setBill(finalised);
        setChangeGiven(change);
        // The drawer opens for the cash handed over, even when it all goes back as change.
        openDrawerForTenders(tenders);
      })
      .catch(async (error: unknown) => {
        // restiq-backend#340: whatever the bill is waiting on goes on screen, with its own way to cancel.
        if (error instanceof PosApiError && error.code === "payment_pending" && (await terminal.recheckWaiting())) return;
        if (discount && error instanceof PosApiError && error.code && DISCOUNT_PIN_ERROR_CODES.has(error.code)) setDiscountPinRejected(true);
        else setFinalizeError(errorMessage(error, "Couldn't close this bill."));
      })
      .finally(() => {
        finalizing.current = false;
        setFinalizeBusy(false);
      });
  }

  return (
    <div data-testid="bill-settle-view" className="flex flex-1 flex-col">
      <header className="flex items-center gap-4 border-b border-border/60 px-4 py-3 sm:px-6">
        <Link href={`/pos/orders?orderId=${encodeURIComponent(orderId)}`} data-testid="back-to-order" className="inline-flex min-h-10 items-center text-sm text-primary underline-offset-4 hover:underline">
          ← Back to order
        </Link>
        <p className="font-headline text-lg font-bold text-primary">NiftyPOS</p>
      </header>

      {/* Below md (issue #229) the bill stacks under the pay column (restiq-web#469: amount due and
          its action first on a phone) and the column scrolls. */}
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto md:flex-row md:overflow-hidden">
        <BillSummary
          bill={bill}
          lines={order.lines}
          currency={menu.currency}
          originLabel={orderOriginLabel(order)}
          pendingDiscount={pendingDiscount}
          onAddDiscount={moneyTaken ? undefined : () => setDiscountDialogOpen(true)}
        />

        {readOnly ? (
          <section data-testid="bill-finalised-panel" className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center max-md:order-first">
            <p className="font-headline text-xl font-semibold text-status-available">Paid</p>
            <p data-testid="paid-total" className="font-headline text-3xl font-bold tabular-nums text-foreground">
              {formatMinor(bill.totalMinor, menu.currency)}
            </p>
            {changeGiven > 0 && (
              <p data-testid="finalised-change-due" className="font-headline text-2xl font-bold tabular-nums text-foreground">
                Change due {formatMinor(changeGiven, menu.currency)}
              </p>
            )}
            {/* Issue #226 removed every action here; restiq-web#469 brings them
                back at the owner's request (issue #277): back to the floor,
                a receipt, and a quiet Refund link (also on the Payments list, #405). */}
            <div className="flex flex-wrap justify-center gap-2">
              <Button asChild size="lg" data-testid="paid-back-to-tables">
                <Link href="/pos/table-map">Back to tables</Link>
              </Button>
              <PrintBillButton billId={bill.id} label="Print receipt" testId="paid-print-receipt" size="lg" />
            </div>
            <Link
              href={`/pos/orders/refund?orderId=${encodeURIComponent(orderId)}&billId=${encodeURIComponent(bill.id)}`}
              data-testid="paid-refund-link"
              className="inline-flex min-h-10 items-center text-sm text-muted-foreground underline-offset-4 hover:underline"
            >
              Refund
            </Link>
          </section>
        ) : approvalRefresh !== "idle" ? (
          <section
            role="status"
            data-testid="card-approved-refresh"
            className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center max-md:order-first"
          >
            <p className="font-headline text-xl font-semibold text-status-available">Card approved</p>
            {approvalRefresh === "loading" ? (
              <p className="text-sm text-foreground">Updating the bill...</p>
            ) : (
              <>
                <p className="text-sm text-foreground">
                  The card payment went through, but the bill could not be updated. Do not charge the card again.
                </p>
                <Button size="lg" data-testid="card-approved-refresh-retry" onClick={refreshAfterApproval}>
                  Retry
                </Button>
              </>
            )}
          </section>
        ) : (
          <div className="flex flex-1 flex-col max-md:order-first">
            {terminal.intent ? (
              <TerminalIntentPanel
                intent={terminal.intent}
                currency={menu.currency}
                busy={terminal.busy}
                onCancel={terminal.cancel}
                onDismiss={terminal.dismiss}
                onRetry={terminal.send}
                onSimulate={terminal.simulate}
                sandbox={terminal.sandbox}
              />
            ) : (
              <TenderKeypad
                currency={menu.currency}
                remainingMinor={Math.max(0, remainingMinor)}
                tenders={pendingTenders}
                capturedTenders={bill.tenders.filter((tender) => isElectronicMethod(tender.method))}
                onAddTender={handleAddTender}
                onRemoveTender={handleRemoveTender}
                onSendToTerminal={terminal.available ? terminal.send : undefined}
                terminalBusy={terminal.busy}
                readers={terminal.readers}
                readersLoading={terminal.readersLoading}
                readerId={terminal.readerId}
                onSelectReader={terminal.selectReader}
                changeMinor={cashChangeMinor(totalMinor, bill, pendingTenders, menu.currency)}
                cashLocked={shiftOpen === false}
              />
            )}
            <footer className="border-t border-border/60 p-4">
              <GuestPaymentNotice
                payments={terminal.guestPayments}
                currency={menu.currency}
                onEnded={(message) => {
                  setFinalizeError(message);
                  void terminal.recheckWaiting();
                }}
              />
              {terminal.error && (
                <p role="alert" data-testid="intent-error" className="mb-2 text-sm text-status-alert">
                  {terminal.error}
                </p>
              )}
              {discountPinRejected && pendingDiscount && (
                <div role="alert" data-testid="discount-pin-rejected" className="mb-2 flex flex-col gap-2 text-sm text-status-alert">
                  <p>The manager PIN for the discount was not accepted. The bill is not closed.</p>
                  <div className="flex flex-wrap gap-2">
                    <Button variant="outline" className="text-foreground" data-testid="discount-pin-reenter" onClick={() => setReenterPinOpen(true)}>
                      Re-enter manager PIN
                    </Button>
                    <Button
                      variant="outline"
                      className="text-foreground"
                      data-testid="discount-pin-remove"
                      onClick={removeDiscount}
                    >
                      Remove discount
                    </Button>
                  </div>
                </div>
              )}
              {finalizeError && (
                <p role="alert" data-testid="finalize-error" className="mb-2 text-sm text-status-alert">
                  {finalizeError}
                </p>
              )}
              <div className="flex gap-2">
                {finalizeBusy ? (
                  <p role="status" data-testid="finalize-busy" className="flex flex-1 items-center text-sm font-semibold text-foreground">
                    Closing bill…
                  </p>
                ) : (
                  coveredNow && (
                    <Button size="lg" className="flex-1" data-testid="finalize-bill" onClick={() => handleFinalize()}>
                      Close bill
                    </Button>
                  )
                )}
                <PrintBillButton billId={bill.id} label="Print bill" testId="print-bill" size="lg" />
              </div>
            </footer>
          </div>
        )}
      </div>

      <DiscountDialog
        open={discountDialogOpen}
        subtotalMinor={bill.subtotalMinor}
        currency={menu.currency}
        onCancel={() => setDiscountDialogOpen(false)}
        onApply={setPendingDiscount}
        onRemove={pendingDiscount ? removeDiscount : undefined}
        existingDiscount={pendingDiscount}
      />

      {pendingDiscount && (
        <ManagerPinDialog
          open={reenterPinOpen}
          onOpenChange={setReenterPinOpen}
          actionTitle="Discount above threshold"
          summary={`Discount ${formatMinor(pendingDiscount.amountMinor, menu.currency)}. The PIN is checked when the bill is closed.`}
          reasonCodeOptions={[{ value: pendingDiscount.reason, label: pendingDiscount.reason }]}
          onApprove={(pin) => {
            const next = { ...pendingDiscount, managerPin: pin };
            setPendingDiscount(next);
            // Pass the new PIN straight in: the state update has not landed yet.
            handleFinalize(bill, pendingTenders, next);
            return Promise.resolve({ ok: true as const });
          }}
        />
      )}
    </div>
  );
}

function LoadingShell() {
  return (
    <div data-testid="bill-settle-loading" className="flex flex-1 flex-col gap-4 p-6">
      <Skeleton className="h-8 w-64" />
      <Skeleton className="h-96 w-full rounded-lg" />
    </div>
  );
}

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof PosApiError ? error.message : fallback;
}
