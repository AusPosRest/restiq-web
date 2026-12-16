"use client";

import { usePosSession } from "../pos-session";
import { TerminalScreen } from "./terminal-screen";

// The simulated card terminal (issue #188): the outlet comes from the
// signed-in session (restiq-web#608), same pattern as ../printer/page.tsx - the
// pending-intents endpoint scopes to the session's own outlet.
export default function PosTerminalPage() {
  const session = usePosSession();
  return <TerminalScreen outletId={session?.outlet.id ?? ""} outletName={session?.outlet.name ?? ""} />;
}
