"use client";

import { usePosSession } from "../../pos-session";
import { DeviceStatusScreen } from "./device-status-screen";

// The outlet id comes from the signed-in session (restiq-web#608), same
// pattern as (shell)/shift/page.tsx - the real backend's attendance endpoint
// scopes to the session's own outlet, no picker needed.
export default function PosStatusPage() {
  return <DeviceStatusScreen outletId={usePosSession()?.outlet.id ?? ""} />;
}
