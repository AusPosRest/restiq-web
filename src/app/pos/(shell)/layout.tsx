"use client";

import { usePosSession } from "../pos-session";
import { ShiftBar } from "./shift-bar";

// Post-login POS shell (EXPERIENCE.md "Shift chrome"): a persistent top bar
// with the shift-status/clock indicator, present on every screen after PIN
// login. This story's scope is CAP-1 only - later stories add table map/QSR
// counter nav alongside it, same layering as /admin's (shell) group.
//
// Staff and outlet come from the session context (restiq-web#608 - see
// ../pos-session.tsx), which the hosted build fills from the pos_staff cookie
// and the app build from storage. No fetch: restiq-backend's real contract has
// no `/pos/v1/auth/me` (only login, select-outlet, and clock/out).
export default function PosShellLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <div className="flex min-h-screen flex-1 flex-col">
      <ShiftBar initial={usePosSession()} />
      <main className="flex flex-1 flex-col p-4 sm:p-6 lg:p-8">{children}</main>
    </div>
  );
}
