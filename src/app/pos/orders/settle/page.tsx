"use client";

// restiq-web#608: was orders/[orderId]/settle/page.tsx - see ../page.tsx for why the order is a query parameter.
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { BillSettleView } from "../[orderId]/settle/bill-settle-view";

function Settle() {
  return <BillSettleView orderId={useSearchParams().get("orderId") ?? ""} />;
}

export default function PosBillSettlePage() {
  return (
    <Suspense>
      <Settle />
    </Suspense>
  );
}
