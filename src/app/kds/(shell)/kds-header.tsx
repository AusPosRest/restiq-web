"use client";

// The shared "quiet header" every KDS mode renders (EXPERIENCE.md:
// "the choice persists per browser... changeable from a quiet header
// control", "four sibling modes, one header switcher" - no deep hierarchy,
// a KDS is a single-purpose appliance). Not a Next.js layout: a shared
// layout above `station/[stationId]` never receives that dynamic segment's
// params, so each page renders this directly with whatever station name it
// already has in scope.
//
// Issue #281: one row on a wall screen or tablet (station | mode tabs |
// clock, sound, sign out), the tabs drop to their own full-width row on a
// phone. Sticky so the mode switcher never scrolls away with a long board.
// Every control is >=44px, and this component is the one place all four
// modes' nav lives, so a re-skin or added mode is an edit here, not per-page.
import { useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { LogOut, Volume2, VolumeX } from "lucide-react";
import { setSoundEnabled, useSoundEnabled } from "../kds-sound";

export type KdsMode = "station" | "expo" | "bumped" | "all-day";

const NAV: { mode: KdsMode; label: string; href: string }[] = [
  { mode: "station", label: "Station", href: "/kds" },
  { mode: "expo", label: "Expo", href: "/kds/expo" },
  { mode: "bumped", label: "Done", href: "/kds/bumped" },
  { mode: "all-day", label: "All-Day", href: "/kds/all-day" },
];

// One-line explainer per tab (issue #134: "none of the four tabs... explain
// what they are"). Kept here, not per-page, so the four modes' copy can
// never drift out of sync with each other.
const TAB_SUBTITLES: Record<KdsMode, string> = {
  station: "Tickets for this station, oldest first — tap each item as you cook it, then Ready once they are all done",
  expo: "Everything across stations that's ready to go out",
  bumped: "Finished in the last 12 hours — reopen one if a plate comes back",
  "all-day": "Counts of everything fired today",
};

// Minute-resolution store: the snapshot only changes when the minute does, and
// the server snapshot is null so hydration never mismatches on the time.
function subscribeToClock(onTick: () => void): () => void {
  const id = setInterval(onTick, 10_000);
  return () => clearInterval(id);
}

function KdsClock() {
  const minute = useSyncExternalStore(subscribeToClock, () => Math.floor(Date.now() / 60_000), () => null);
  return (
    <time data-testid="kds-clock" className="hidden min-w-14 text-right text-sm font-medium tabular-nums text-muted-foreground sm:block">
      {minute === null ? "" : new Date(minute * 60_000).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
    </time>
  );
}

export function KdsHeader({ activeMode, stationName }: Readonly<{ activeMode: KdsMode; stationName?: string }>) {
  const router = useRouter();
  const soundOn = useSoundEnabled();

  async function signOut(): Promise<void> {
    await fetch("/pos/auth/logout", { method: "POST" }).catch(() => undefined);
    router.replace("/pos/login");
  }

  return (
    <header data-testid="kds-header" className="sticky top-0 z-20 border-b border-border/60 bg-card px-3 py-2 sm:px-4">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="flex min-w-0 items-center gap-3">
          <p data-testid="kds-header-title" className="truncate font-headline text-xl font-bold tracking-tight text-foreground uppercase">
            {stationName ?? "Kitchen Display"}
          </p>
          {activeMode === "station" && (
            <Link
              href="/kds?reselect=1"
              data-testid="kds-change-station"
              className="flex min-h-9 shrink-0 items-center rounded-lg border border-border px-3 text-xs font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            >
              Change station
            </Link>
          )}
        </div>

        <nav aria-label="Kitchen display modes" className="order-last flex w-full gap-1 rounded-xl bg-background p-1 sm:order-none sm:w-auto">
          {NAV.map((item) => (
            <Link
              key={item.mode}
              href={item.href}
              data-testid={`kds-nav-${item.mode}`}
              aria-current={activeMode === item.mode ? "page" : undefined}
              title={TAB_SUBTITLES[item.mode]}
              className={`flex min-h-11 flex-1 items-center justify-center rounded-lg px-2 text-sm whitespace-nowrap sm:flex-none sm:px-4 font-semibold transition-colors ${
                activeMode === item.mode ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-accent hover:text-foreground"
              }`}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-1">
          <KdsClock />
          <button
            type="button"
            data-testid="kds-sound-toggle"
            aria-pressed={soundOn}
            aria-label={soundOn ? "Turn sound alerts off" : "Turn sound alerts on"}
            onClick={() => setSoundEnabled(!soundOn)}
            className={`flex min-h-11 min-w-11 items-center justify-center rounded-lg transition-colors hover:bg-accent ${soundOn ? "text-primary" : "text-muted-foreground hover:text-foreground"}`}
          >
            {soundOn ? <Volume2 className="size-5" aria-hidden="true" /> : <VolumeX className="size-5" aria-hidden="true" />}
          </button>
          <button
            type="button"
            data-testid="kds-sign-out"
            onClick={() => void signOut()}
            aria-label="Sign out"
            className="flex min-h-11 min-w-11 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          >
            <LogOut className="size-5" aria-hidden="true" />
          </button>
        </div>
      </div>

      <p data-testid="kds-tab-subtitle" className="mt-1 hidden truncate text-xs text-muted-foreground sm:block">
        {TAB_SUBTITLES[activeMode]}
      </p>
    </header>
  );
}
