"use client";

import { usePosSession } from "../../pos-session";
import { PaymentsScreen } from "./payments-screen";

// Outlet id comes from the signed-in session (restiq-web#608), same as status/page.tsx.
export default function PosPaymentsPage() {
  return <PaymentsScreen outletId={usePosSession()?.outlet.id ?? ""} />;
}
