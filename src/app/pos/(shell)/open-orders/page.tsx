"use client";

import { usePosSession } from "../../pos-session";
import { OpenOrdersScreen } from "./open-orders-screen";

// outletId/currentStaffId come from the signed-in session (restiq-web#608 -
// ../../pos-session.tsx), never a client-entered value: the list is scoped to
// the session's own outlet, and "is this order mine" needs the signed-in staff id.
export default function PosOpenOrdersPage() {
  const session = usePosSession();
  return <OpenOrdersScreen outletId={session?.outlet.id ?? ""} currentStaffId={session?.staff.id ?? ""} />;
}
