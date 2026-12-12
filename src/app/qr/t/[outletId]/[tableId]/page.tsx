import { cookies } from "next/headers";
import { GUEST_DISPLAY_COOKIE, GUEST_SESSION_COOKIE, parseGuestSessionDisplay } from "@/lib/guest-session";
import { tokenIsExpired } from "@/lib/session-token";
import { checkAvailability } from "./availability";
import { UnavailableView } from "./unavailable-view";
import { WelcomeFlow } from "./welcome-flow";
import { fetchTableWelcome } from "./welcome";

// The table-QR entry URL (SPEC Assumptions: "a documented per-table URL
// pattern suffices for the demo") - CAP-1's Q1 Welcome / Q2 Session PIN.
// Server component so the qr_ordering capability gate is resolved before any
// guest-facing UI renders, never leaking the menu when ordering is disabled
// (SPEC success signal). The real backend has no per-table session-status
// lookup (see availability.ts) - whether a session is already open for this
// table is discovered reactively by WelcomeFlow itself, not here.
export default async function GuestTableEntryPage({
  params,
}: {
  params: Promise<{ outletId: string; tableId: string }>;
}) {
  const { outletId, tableId } = await params;
  const result = await checkAvailability(outletId, tableId);

  if (result.kind !== "available") {
    return (
      <UnavailableView
        tableBusy={result.kind === "unavailable" && result.reason === "table_busy"}
        unreachable={result.kind === "unreachable"}
      />
    );
  }

  // Issue #571: a guest who re-scans keeps their live session - but only for
  // this exact outlet and table (the display cookie records both).
  const cookieStore = await cookies();
  const token = cookieStore.get(GUEST_SESSION_COOKIE)?.value;
  const display = parseGuestSessionDisplay(cookieStore.get(GUEST_DISPLAY_COOKIE)?.value);
  const canContinue = token !== undefined && !tokenIsExpired(token) && display?.outletId === outletId && display.tableId === tableId;

  return <WelcomeFlow outletId={outletId} tableId={tableId} welcome={await fetchTableWelcome(outletId, tableId)} canContinue={canContinue} />;
}
