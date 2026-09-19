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
// Nav links to /pos/shift, /pos/open-orders and /pos/status used to live
// here (CAP-10/CAP-5/CAP-11); restiq-web#268 moved them into the persistent
// PosNav rail/tab bar, so this bar keeps only brand, staff/outlet display,
// connectivity, and the clock-out/sign-out actions.
import { LogOut, Wifi, WifiOff } from "lucide-react";
import { useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { clockOut } from "../api";
import { LoadErrorPanel } from "./data-states";
import type { PosStaffDisplay } from "@/lib/pos-session";

async function signOut(): Promise<void> {
  await fetch("/pos/auth/logout", { method: "POST" }).catch(() => undefined);
}

// Real browser connectivity, not a mock (restiq-web#268) - navigator.onLine
// plus the online/offline window events, read via useSyncExternalStore so
// server render (no window) falls back to "online" with no effect/setState
// needed.
function subscribeOnline(callback: () => void): () => void {
  window.addEventListener("online", callback);
  window.addEventListener("offline", callback);
  return () => {
    window.removeEventListener("online", callback);
    window.removeEventListener("offline", callback);
  };
}

function useOnline(): boolean {
  return useSyncExternalStore(subscribeOnline, () => navigator.onLine, () => true);
}

export function ShiftBar({ initial }: Readonly<{ initial: PosStaffDisplay | null }>) {
  const router = useRouter();
  const [clockingOut, setClockingOut] = useState(false);
  const [failed, setFailed] = useState(false);
  const online = useOnline();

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

  return (
    <header data-testid="pos-shift-bar" className="flex h-14 items-center justify-between gap-3 print:hidden border-b border-border/40 bg-card px-3 sm:px-6">
      <div className="flex items-center gap-4">
        <p className="font-headline text-sm font-bold tracking-tight text-primary">RESTIQ</p>
        {online ? (
          <span
            data-testid="pos-status-online"
            className="flex items-center gap-1.5 rounded-full bg-accent px-3 py-1 text-xs font-medium text-status-available"
          >
            <Wifi className="size-3.5" aria-hidden="true" /> Online
          </span>
        ) : (
          <span
            data-testid="pos-status-online"
            className="flex items-center gap-1.5 rounded-full bg-accent px-3 py-1 text-xs font-medium text-status-alert"
          >
            <WifiOff className="size-3.5" aria-hidden="true" /> Offline
          </span>
        )}
      </div>

      {failed ? (
        <LoadErrorPanel testId="pos-shift-bar-error" message="Couldn't clock out." onRetry={() => void handleClockOut()} />
      ) : initial ? (
        <div className="flex items-center gap-4">
          <div className="text-right">
            <p data-testid="pos-shift-bar-staff-name" className="text-sm font-medium text-foreground">
              {initial.staff.name}
            </p>
            <p data-testid="pos-shift-bar-clock-status" className="hidden text-xs text-muted-foreground sm:block">
              {initial.outlet.name}
            </p>
          </div>
          <button
            type="button"
            data-testid="pos-shift-bar-clock-out"
            disabled={clockingOut}
            onClick={() => void handleClockOut()}
            className="rounded-lg border border-primary/50 px-3 py-1.5 text-xs font-semibold text-primary transition-colors hover:bg-primary/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
          >
            Clock Out
          </button>
          <button
            type="button"
            data-testid="pos-shift-bar-sign-out"
            onClick={() => void handleSignOut()}
            aria-label="Sign out"
            className="flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <LogOut className="size-3.5" aria-hidden="true" /> <span className="hidden sm:inline">Sign out</span>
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
          className="flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <LogOut className="size-3.5" aria-hidden="true" /> <span className="hidden sm:inline">Sign out</span>
        </button>
      )}
    </header>
  );
}
