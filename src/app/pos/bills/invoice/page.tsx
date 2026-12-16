"use client";

// restiq-web#608: was bills/[billId]/invoice/page.tsx. The bill rides in the query string
// (/pos/bills/invoice?billId=...) so the app build can be a static export; the screen's own files
// stay in ../[billId]/invoice/ (see ../../orders/page.tsx).
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { BillInvoiceView } from "../[billId]/invoice/bill-invoice-view";

function Invoice() {
  return <BillInvoiceView billId={useSearchParams().get("billId") ?? ""} />;
}

export default function PosBillInvoicePage() {
  return (
    <Suspense>
      <Invoice />
    </Suspense>
  );
}
