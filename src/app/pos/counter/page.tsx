"use client";

import { usePosSession } from "../pos-session";
import { CounterView } from "./counter-view";

// outletId comes from the signed-in session (restiq-web#608, same pattern as
// table-map/page.tsx) - the real counter-order endpoint is outlet-scoped
// (`POST outlets/:outletId/counter-orders`, restiq-web#98's reconciliation
// of `startCounterOrder`), not a client-entered value.
export default function PosCounterPage() {
  const session = usePosSession();
  return <CounterView outletId={session?.outlet.id ?? ""} currentStaffId={session?.staff.id ?? ""} currentStaffName={session?.staff.name ?? ""} />;
}
