"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { usePosSession } from "../../pos-session";
import { ShiftScreen } from "./shift-screen";
import { safeReturnTo } from "./shift-state";

// The outlet id comes from the signed-in session (restiq-web#608 -
// ../../pos-session.tsx) rather than asking staff to pick an outlet themselves -
// the real backend's openShift/getCurrentShift both scope to the session's
// own outlet. returnTo is read in the browser so the app build can export this page.
function Shift() {
  const session = usePosSession();
  return <ShiftScreen outletId={session?.outlet.id ?? ""} returnTo={safeReturnTo(useSearchParams().get("returnTo") ?? undefined)} />;
}

export default function PosShiftPage() {
  return (
    <Suspense>
      <Shift />
    </Suspense>
  );
}
