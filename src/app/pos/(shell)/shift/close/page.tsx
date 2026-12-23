"use client";

import { usePosSession } from "../../../pos-session";
import { CloseShiftScreen } from "./close-shift-screen";

export default function PosCloseShiftPage() {
  return <CloseShiftScreen outletId={usePosSession()?.outlet.id ?? ""} />;
}
