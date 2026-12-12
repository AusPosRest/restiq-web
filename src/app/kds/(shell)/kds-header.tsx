"use client";

// The shared "quiet header" every KDS mode renders (EXPERIENCE.md:
// "the choice persists per browser... changeable from a quiet header
// control", "four sibling modes, one header switcher" - no deep hierarchy,
// a KDS is a single-purpose appliance). Not a Next.js layout: a shared
// layout above `station/[stationId]` never receives that dynamic segment's
// params, so each page renders this directly with whatever station name it
// already has in scope - simpler than threading a name through app-router
// layout params. Established here for story 2 (issue #66); stories 3-5
// (Expo/Bumped/All-Day) render the same header with their own `activeMode`.
//
// No copy beyond single words/labels (EXPERIENCE.md Voice and Tone -
// "near-silent... no sentences on screen during service"). Every control is
// >=56px (DESIGN.md's touch-target floor) and this component is the one
// place all four modes' nav lives, so a re-skin or added mode is an edit
// here, not per-page.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Dialog } from "radix-ui";
import { LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { TenantTestBadge } from "@/components/tenant-test-badge";

export type KdsMode = "station" | "expo" | "bumped" | "all-day";

// Plain-language tab names (issue #184): each label is the question the
// view answers, not the kitchen term for it - "Station / Expo / Bumped /
// All-Day" meant nothing to anyone who hadn't worked a pass. The term
// itself moves into the subtitle below so trained staff still recognise
// the view. Routes, `KdsMode` values and test ids are unchanged.
const NAV: { mode: KdsMode; label: string; href: string }[] = [
  { mode: "station", label: "Cook", href: "/kds" },
  { mode: "expo", label: "Serve", href: "/kds/expo" },
  { mode: "bumped", label: "Done", href: "/kds/bumped" },
  { mode: "all-day", label: "Counts", href: "/kds/all-day" },
];

// One-line explainer per tab (issue #134: "none of the four tabs... explain
// what they are"), now leading with the kitchen term the label no longer
// carries (issue #184). Kept here, not per-page, so the four modes' copy can
// never drift out of sync with each other.
const TAB_SUBTITLES: Record<KdsMode, string> = {
  station: "Cook - tickets for this station, oldest first; bump when plated",
  expo: "Serve - orders by table; send out when every station is ready",
  bumped: "Done - recall one if a plate comes back",
  "all-day": "Counts - how many of each item is cooking right now",
};

export function KdsHeader({ activeMode, stationName }: Readonly<{ activeMode: KdsMode; stationName?: string }>) {
  const router = useRouter();
  // Issue #549: one stray tap used to sign the whole display out. The question
  // portals into the screen's own .kds-theme wrapper so it keeps the dark theme
  // and fonts (a portal on <body> would sit outside them).
  const [confirmHost, setConfirmHost] = useState<HTMLElement | null>(null);
  const [confirming, setConfirming] = useState(false);

  async function signOut(): Promise<void> {
    await fetch("/pos/auth/logout", { method: "POST" }).catch(() => undefined);
    router.replace("/pos/login");
  }

  return (
    <header data-testid="kds-header" className="flex flex-col gap-1 border-b border-border/40 bg-card px-4 py-2">
      <div className="flex min-h-14 flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <p data-testid="kds-header-title" className="font-headline text-lg font-bold tracking-tight text-foreground uppercase">
            {stationName ?? "Kitchen Display"}
          </p>
          <TenantTestBadge endpoint="/pos/api/tenant" testId="kds-test-badge" />
          {activeMode === "station" && (
            <Link
              href="/kds?reselect=1"
              data-testid="kds-change-station"
              className="flex min-h-11 items-center rounded-lg border border-border px-3 text-xs font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            >
              Change station
            </Link>
          )}
        </div>

        <nav className="flex flex-wrap items-center gap-2">
          {NAV.map((item) => (
            <Link
              key={item.mode}
              href={item.href}
              data-testid={`kds-nav-${item.mode}`}
              aria-current={activeMode === item.mode ? "page" : undefined}
              className={`flex min-h-11 items-center rounded-lg px-4 text-sm font-semibold transition-colors ${
                activeMode === item.mode ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-accent hover:text-foreground"
              }`}
            >
              {item.label}
            </Link>
          ))}
          <button
            type="button"
            data-testid="kds-sign-out"
            onClick={(event) => {
              setConfirmHost(event.currentTarget.closest<HTMLElement>(".kds-theme"));
              setConfirming(true);
            }}
            aria-label="Sign out"
            className="flex min-h-11 items-center gap-1.5 rounded-lg px-3 text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          >
            <LogOut className="size-4" aria-hidden="true" />
          </button>
        </nav>
      </div>

      <p data-testid="kds-tab-subtitle" className="text-xs text-muted-foreground">
        {TAB_SUBTITLES[activeMode]}
      </p>

      <Dialog.Root open={confirming} onOpenChange={setConfirming}>
        <Dialog.Portal container={confirmHost ?? undefined}>
          <Dialog.Overlay className="fixed inset-0 z-40 bg-black/60" />
          <Dialog.Content
            data-testid="kds-sign-out-dialog"
            aria-describedby={undefined}
            className="kds-theme fixed left-1/2 top-1/2 z-50 w-full max-w-sm -translate-x-1/2 -translate-y-1/2 rounded-lg border border-border bg-popover p-6 text-foreground shadow-xl"
          >
            <Dialog.Title className="font-headline text-xl font-bold">Sign this display out?</Dialog.Title>
            <div className="mt-6 flex justify-end gap-2">
              <Button type="button" variant="secondary" className="min-h-14 px-6 text-base" data-testid="kds-sign-out-cancel" autoFocus onClick={() => setConfirming(false)}>
                Cancel
              </Button>
              <Button type="button" className="min-h-14 px-6 text-base" data-testid="kds-sign-out-confirm" onClick={() => void signOut()}>
                Sign out
              </Button>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </header>
  );
}
