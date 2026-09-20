// WaitingOnPanel (DESIGN.md) - expo's sidebar of exactly the not-yet-bumped
// items (SPEC CAP-3 success criterion), oldest-first. Issue #284: which items
// are still being made, with no clocks and no ageing colours - a stale order
// must not read as an alarm.
import { Clock } from "lucide-react";
import { ticketDisplayNumber } from "../station/station-queue-state";
import type { WaitingOnEntry } from "./expo-state";

export function WaitingOnPanel({ entries }: Readonly<{ entries: WaitingOnEntry[] }>) {
  return (
    <aside
      data-testid="kds-waiting-on-panel"
      className="flex w-full shrink-0 flex-col border-t border-border/40 bg-card md:sticky md:top-24 md:max-h-[calc(100dvh-6rem)] md:w-72 md:border-l md:border-t-0"
    >
      <p className="flex items-center gap-1.5 border-b border-border/40 px-3 py-2 text-xs font-bold tracking-wide text-muted-foreground uppercase">
        <Clock className="size-3.5" aria-hidden="true" />
        Waiting on
      </p>

      {entries.length === 0 && (
        <p data-testid="kds-waiting-on-empty" className="p-4 text-sm text-muted-foreground">
          Nothing waiting - every open order is ready.
        </p>
      )}

      {entries.length > 0 && (
        <ul data-testid="kds-waiting-on-list" className="flex-1 space-y-2 overflow-y-auto p-3">
          {entries.map((entry) => (
            <li key={entry.line.id} data-testid={`kds-waiting-on-${entry.line.id}`} className="rounded-lg border border-border/40 px-3 py-2">
              <p className="flex items-baseline gap-1.5 text-sm font-semibold text-foreground">
                <span className="font-headline font-bold tabular-nums">{entry.line.quantity}</span>
                <span>
                  {entry.line.itemName}
                  {entry.line.variantName ? ` (${entry.line.variantName})` : ""}
                </span>
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {entry.stationName ?? "Unrouted"} - {ticketDisplayNumber(entry)}
                {entry.tableLabel ? ` - ${entry.tableLabel}` : ""}
              </p>
            </li>
          ))}
        </ul>
      )}
    </aside>
  );
}
