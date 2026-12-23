"use client";

import { usePosSession } from "../pos-session";
import { TableMap } from "./table-map";

// outletId/currentStaffId/currentStaffName come from the signed-in session
// (restiq-web#608 - ../pos-session.tsx): the real table-map endpoint is
// outlet-scoped and identifying which tile is "your own order" needs the
// signed-in staff id - neither should be a client-entered value.
export default function PosTableMapPage() {
  const session = usePosSession();
  return (
    <TableMap
      outletId={session?.outlet.id ?? ""}
      currentStaffId={session?.staff.id ?? ""}
      currentStaffName={session?.staff.name ?? ""}
    />
  );
}
