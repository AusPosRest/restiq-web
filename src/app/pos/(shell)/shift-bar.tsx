"use client";

// Persistent shift-status/clock indicator (CAP-1) - the lightweight top bar
// this story's scope calls for; later stories add table map/order-taking nav
// alongside it. Staff/outlet display comes from the layout's server-side
// cookie read (see ../(shell)/layout.tsx) rather than a client fetch -
// restiq-backend's real contract has no session read-back endpoint, only
// login, select-outlet, and clock/out (see api.ts's file header).
//
// The real backend only supports clocking *out* - clock-in is automatic on
// login (once per local calendar day), not a client-toggled action - so
// unlike the login-time guess this mirrors, there is no Clock In state to
// render here: reaching this shell at all means the staff member is clocked
// in, and the only action is ending that shift.
//
// CAP-10 (shift & cash management, story 2) folds its "shift gates the main
// loop" affordance in here as a plain nav link to /pos/shift, not a live
// status fetch - this component's first test asserts zero client fetches on
// mount (server-cookie display only), so the actual open/float/closed state
// renders on /pos/shift itself (which already fetches it for its own
// dashboard) rather than duplicating that fetch here.
//
// CAP-5 (open & held orders, story 6) adds the same kind of plain nav link to
// /pos/open-orders - EXPERIENCE.md's Information Architecture: "reachable
// from anywhere via a persistent nav icon". The list itself lives on that
// route (src/app/pos/(shell)/open-orders/), not here, same "link, not a
// fetch" discipline as the Shift link above.
//
// CAP-11 (device & staff attendance status, story 11) adds the same shape of
// plain nav link to /pos/status - the attendance list and mocked device
// panel fetch on that screen itself.
//
// restiq-web#437: the connectivity pill and Sync issues link come from
// ../hub-status.tsx, whose poller lives in the /pos layout.
//
// restiq-web#501: Clock Out opens a confirm (same radix Dialog styling as
// shift/close/blind-count-keypad.tsx); only its confirm button clocks out, and
// a failure shows inside the dialog so the nav row stays put.
import { ArrowLeft, ClipboardList, LogOut, MonitorSmartphone, Receipt, Wallet } from "lucide-react";
import Link from "next/link";
import { Dialog } from "radix-ui";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { clockOut } from "../api";
import { HubStatusStrip } from "../hub-status";
import { Button } from "@/components/ui/button";
import { posLandingPath, type PosStaffDisplay } from "@/lib/pos-session";

async function signOut(): Promise<void> {
  await fetch("/pos/auth/logout", { method: "POST" }).catch(() => undefined);
}

export function ShiftBar({ initial }: Readonly<{ initial: PosStaffDisplay | null }>) {
  const router = useRouter();
  const [clockingOut, setClockingOut] = useState(false);
  const [failed, setFailed] = useState(false);
  const [confirming, setConfirming] = useState(false);

  async function handleClockOut() {
    setClockingOut(true);
    setFailed(false);
    try {
      await clockOut();
      await signOut();
      router.replace("/pos/login");
    } catch {
      setFailed(true);
      setClockingOut(false);
    }
  }

  async function handleSignOut() {
    await signOut();
    router.replace("/pos/login");
  }

  const sellHref = posLandingPath(initial?.outlet.type);

  return (
    <header data-testid="pos-shift-bar" className="flex min-h-14 flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-border/40 bg-card px-4 sm:px-6">
      <div className="flex shrink-0 items-center gap-4">
        <p className="font-headline text-sm font-bold tracking-tight text-primary">NiftyPOS</p>
        <HubStatusStrip pillTestId="pos-status-online" />
      </div>

      {initial ? (
        // Wraps onto its own row on a phone (restiq-web#384) so every link shows; min-w-0 + wrap keeps the page from widening (#444).
        <div data-testid="pos-shift-bar-links" className="flex min-w-0 max-w-full flex-wrap items-center justify-end gap-x-4 gap-y-1 py-1 max-md:basis-full max-md:justify-start">
          <div className="shrink-0 text-right">
            <p data-testid="pos-shift-bar-staff-name" className="text-sm font-medium text-foreground">
              {initial.staff.name}
            </p>
            <p data-testid="pos-shift-bar-clock-status" className="text-xs text-muted-foreground">
              {initial.outlet.name}
            </p>
          </div>
          {/* restiq-web#470: every shell page needs a way back to selling; the outlet type that picks the landing screen at login picks it here too (the mode toggle persists nothing). */}
          <Link
            href={sellHref}
            data-testid="pos-shift-bar-sell-link"
            className="flex items-center gap-1.5 min-h-10 shrink-0 rounded-lg px-2 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <ArrowLeft className="size-3.5" aria-hidden="true" /> {sellHref === "/pos/counter" ? "Counter" : "Tables"}
          </Link>
          <Link
            href="/pos/open-orders"
            data-testid="pos-shift-bar-open-orders-link"
            className="flex items-center gap-1.5 min-h-10 shrink-0 rounded-lg px-2 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <ClipboardList className="size-3.5" aria-hidden="true" /> Open orders
          </Link>
          <Link
            href="/pos/shift"
            data-testid="pos-shift-bar-shift-link"
            className="flex items-center gap-1.5 min-h-10 shrink-0 rounded-lg px-2 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Wallet className="size-3.5" aria-hidden="true" /> Shift
          </Link>
          <Link
            href="/pos/payments"
            data-testid="pos-shift-bar-payments-link"
            className="flex items-center gap-1.5 min-h-10 shrink-0 rounded-lg px-2 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Receipt className="size-3.5" aria-hidden="true" /> Payments
          </Link>
          <Link
            href="/pos/status"
            data-testid="pos-shift-bar-status-link"
            className="flex items-center gap-1.5 min-h-10 shrink-0 rounded-lg px-2 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <MonitorSmartphone className="size-3.5" aria-hidden="true" /> Status
          </Link>
          <button
            type="button"
            data-testid="pos-shift-bar-clock-out"
            disabled={clockingOut}
            onClick={() => {
              setFailed(false);
              setConfirming(true);
            }}
            className="min-h-10 shrink-0 rounded-lg border border-primary/50 px-3 py-1.5 text-xs font-semibold text-primary transition-colors hover:bg-primary/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
          >
            Clock Out
          </button>
          <Dialog.Root open={confirming} onOpenChange={(next) => !next && !clockingOut && setConfirming(false)}>
            <Dialog.Portal>
              <Dialog.Overlay className="fixed inset-0 z-40 bg-black/60" />
              <Dialog.Content
                data-testid="clock-out-dialog"
                className="pos-theme fixed left-1/2 top-1/2 z-50 w-full max-w-md -translate-x-1/2 -translate-y-1/2 max-h-[calc(100dvh-1rem)] overflow-y-auto rounded-lg border border-border/60 bg-popover p-6 text-foreground shadow-xl"
              >
                <Dialog.Title className="font-headline text-lg font-semibold">Clock out?</Dialog.Title>
                <Dialog.Description className="mt-2 text-sm text-muted-foreground">
                  This ends your work day and signs you out. It does not close the cash shift.
                </Dialog.Description>
                {failed && (
                  <p role="alert" data-testid="clock-out-error" className="mt-3 text-sm text-status-alert">
                    Couldn&apos;t clock out. Check the connection and try again.
                  </p>
                )}
                <div className="mt-4 flex justify-end gap-2">
                  <Button type="button" variant="secondary" data-testid="clock-out-cancel" disabled={clockingOut} onClick={() => setConfirming(false)}>
                    Stay signed in
                  </Button>
                  <Button type="button" data-testid="clock-out-confirm" disabled={clockingOut} onClick={() => void handleClockOut()}>
                    {clockingOut ? "Clocking out..." : "Clock out"}
                  </Button>
                </div>
              </Dialog.Content>
            </Dialog.Portal>
          </Dialog.Root>
          <button
            type="button"
            data-testid="pos-shift-bar-sign-out"
            onClick={() => void handleSignOut()}
            aria-label="Sign out"
            className="flex items-center gap-1.5 min-h-10 shrink-0 rounded-lg px-2 py-1.5 text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <LogOut className="size-3.5" aria-hidden="true" /> Sign out
          </button>
        </div>
      ) : (
        // Shouldn't happen - the proxy only lets a request in here with a
        // valid pos_session, and the login/select-outlet routes always set
        // pos_staff alongside it. Falls back to just Sign out rather than
        // a dead end if the display cookie is ever missing anyway.
        <button
          type="button"
          data-testid="pos-shift-bar-sign-out"
          onClick={() => void handleSignOut()}
          aria-label="Sign out"
          className="flex items-center gap-1.5 min-h-10 shrink-0 rounded-lg px-2 py-1.5 text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <LogOut className="size-3.5" aria-hidden="true" /> Sign out
        </button>
      )}
    </header>
  );
}
