"use client";

import { usePosSession } from "../pos-session";
import { PrinterScreen } from "./printer-screen";

// The simulated receipt printer (issue #172): the outlet comes from the
// signed-in session (restiq-web#608), same pattern as (shell)/status/page.tsx -
// the spool endpoint scopes to the session's own outlet.
export default function PosPrinterPage() {
  const session = usePosSession();
  return <PrinterScreen outletId={session?.outlet.id ?? ""} outletName={session?.outlet.name ?? ""} />;
}
