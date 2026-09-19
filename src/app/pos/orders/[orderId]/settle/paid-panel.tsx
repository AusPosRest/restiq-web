"use client";

// The settle screen once a bill is finalised (issue #277): a clear Paid state
// with the receipt actions and one Done, instead of a dead end whose only exit
// was "Back to order" (a closed order that still looked editable). Reverses
// part of #226 at the owner's request; Refund stays a quiet link.
import Link from "next/link";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PrintBillButton } from "../../../print-bill-button";
import { formatMinor } from "../../../(shell)/shift/shift-state";
import { TENDER_METHOD_LABEL, type BillView } from "./bill-state";

export function PaidPanel({ bill, orderId, currency, tableLabel }: Readonly<{ bill: BillView; orderId: string; currency: string; tableLabel: string | null }>) {
  const tenders = bill.tenders.map((tender) => `${TENDER_METHOD_LABEL[tender.method]}${tender.reference ? ` · ref ${tender.reference}` : ""}`).join(" + ");

  return (
    <section data-testid="bill-finalised-panel" className="flex flex-1 flex-col items-center justify-center gap-2 p-6 text-center">
      <div className="flex size-11 items-center justify-center rounded-full bg-status-available/15 text-status-available">
        <Check className="size-6" aria-hidden="true" />
      </div>
      <p data-testid="paid-title" className="font-headline text-xl font-semibold">
        Paid · {formatMinor(bill.totalMinor, currency)}
      </p>
      {tenders && (
        <p data-testid="paid-tenders" className="text-sm text-muted-foreground">
          {tenders}
        </p>
      )}
      <div className="mt-4 grid w-full max-w-xs grid-cols-2 gap-2">
        <PrintBillButton billId={bill.id} label="Print receipt" />
        <Button asChild size="lg" variant="outline" data-testid="view-invoice">
          <Link href={`/pos/bills/${bill.id}/invoice`}>View invoice</Link>
        </Button>
        {/* A table order goes back to the floor; a counter order to a fresh counter order. */}
        <Button asChild size="lg" className="col-span-2" data-testid="paid-done">
          <Link href={tableLabel ? "/pos/table-map" : "/pos/counter"}>Done</Link>
        </Button>
      </div>
      <p className="text-sm text-muted-foreground">
        {tableLabel && `Table ${tableLabel} is free again · `}
        <Link href={`/pos/orders/${orderId}/refund?billId=${bill.id}`} data-testid="paid-refund" className="underline underline-offset-4">
          Refund…
        </Link>
      </p>
    </section>
  );
}
