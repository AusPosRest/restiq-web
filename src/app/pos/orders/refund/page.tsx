"use client";

// restiq-web#608: was orders/[orderId]/refund/page.tsx - see ../page.tsx for why the order is a query parameter.
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { RefundView } from "../[orderId]/refund/refund-view";

// `billId` rides in the query string because the real refund endpoint
// targets the Bill, not the Order (bills.controller.ts's `POST
// bills/:id/refund`, read directly), and there is no lookup-by-orderId route
// - the POS Payments list's "Refund" link (issue #405) has each finalized
// bill's real id in hand, so it passes it along here.
function Refund() {
  const params = useSearchParams();
  return <RefundView orderId={params.get("orderId") ?? ""} billId={params.get("billId")} fromPayments={params.get("from") === "payments"} />;
}

export default function PosRefundPage() {
  return (
    <Suspense>
      <Refund />
    </Suspense>
  );
}
