"use client";

// restiq-web#608: was orders/[orderId]/page.tsx. The order rides in the query string
// (/pos/orders?orderId=...) so the app build can be a static export - there is no page per order to
// write to disk. next.config.ts redirects the old address in the hosted build.
// ponytail: the screen's own files stay in ./[orderId]/ (no page there now, so it is not a route) -
// moving them is a rename-only change for its own pull request.
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { usePosSession } from "../pos-session";
import { OrderTakingView } from "./[orderId]/order-taking-view";

// currentStaffId comes from the signed-in session, never a client-entered
// value: "is this my own line/order" needs the signed-in staff id.
function Order() {
  const session = usePosSession();
  return <OrderTakingView orderId={useSearchParams().get("orderId") ?? ""} currentStaffId={session?.staff.id ?? ""} />;
}

export default function PosOrderPage() {
  return (
    <Suspense>
      <Order />
    </Suspense>
  );
}
