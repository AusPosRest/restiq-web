"use client";

// K1 Station Queue (CAP-2, issue #66) - the station board: a responsive grid
// of TicketCards, oldest first (top-left). Issue #281: a grid instead of a
// sideways-scrolling rail, so a wall screen shows every ticket at once, a
// tablet wraps to fewer columns, and a phone stacks one per row.
// The screen owns two timers: the 5s data poll (use-station-queue.ts) and the
// shared 1s "now" tick (use-now.ts) that recomputes every card's ageing
// color/elapsed time between polls (EXPERIENCE.md: "ageing color changes are
// computed client-side from firedAt + thresholds between polls so urgency
// never waits for a fetch").
import { useCallback, useEffect, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { useKdsOutlet } from "../../kds-outlet-context";
import { KdsHeader } from "../kds-header";
import { Skeleton } from "../../data-states";
import { listStations, type StationView } from "../../api";
import { playChime } from "../../kds-sound";
import { useKdsLoad } from "../../use-kds-load";
import { useNow } from "../../use-now";
import { useStationQueue } from "./use-station-queue";
import { useTicketActions } from "./use-ticket-actions";
import { sortOldestFirst } from "./station-queue-state";
import { nextLineProgress, pruneLineProgress, readLineProgress, setLineProgress, writeLineProgress, type LineProgressMap } from "./line-progress";
import { TicketCard } from "./ticket-card";

/** Seconds/minutes-ago phrasing for the reconnecting notice - plain words, per EXPERIENCE.md's one voice exception ("a failed poll... states plainly what happened"). */
function timeAgo(lastUpdatedAt: number, nowMs: number): string {
  const seconds = Math.max(0, Math.floor((nowMs - lastUpdatedAt) / 1000));
  if (seconds < 60) return `${seconds}s ago`;
  return `${Math.floor(seconds / 60)}m ${seconds % 60}s ago`;
}

function stationLookup(stations: StationView[] | null, stationId: string): StationView | undefined {
  return stations?.find((station) => station.id === stationId);
}

export function StationQueueScreen({ stationId }: Readonly<{ stationId: string }>) {
  const outlet = useKdsOutlet();
  const nowMs = useNow();

  // Only used to resolve the station's display name and its
  // ageingThresholdMinutes for the ageing frame - the queue's tickets come
  // from useStationQueue's own poll below, never composed from this read.
  // useCallback keeps this stable across renders - see kds-entry.tsx's
  // identical comment (an inline lambda recreated every render would make
  // useKdsLoad's effect re-fetch in a loop).
  const loadStations = useCallback(() => listStations(outlet.id), [outlet.id]);
  const { data: stations } = useKdsLoad(`outlets/${outlet.id}/stations`, loadStations);
  const station = stationLookup(stations, stationId);
  const stationName = stationId === "unrouted" ? "Unrouted" : (station?.name ?? "Station");
  const ageingThresholdMinutes = station?.ageingThresholdMinutes ?? 10;

  const { loading, tickets, failed, lastUpdatedAt, refresh, hide, unhide, markStarted, unmarkStarted } = useStationQueue(outlet.id, stationId);
  const { pendingIds, errors, start, bump, recall, refire } = useTicketActions(refresh, {
    onStart: markStarted,
    onStartFailed: unmarkStarted,
    onBump: hide,
    onBumpFailed: unhide,
  });

  // One item at a time (issue #287): per-line marks for this screen, kept in
  // localStorage so the 5s poll and a reload don't wipe what the cook tapped.
  // Lazy init runs on the client only - this component is "use client" and
  // the board renders after its first fetch, so there's no SSR mismatch.
  const [lineProgress, setLineProgressMap] = useState<LineProgressMap>(() => readLineProgress(stationId));

  function handleTapLine(ticketId: string, lineId: string, ticketQueued: boolean) {
    setLineProgressMap((current) => {
      const updated = setLineProgress(current, lineId, nextLineProgress(current[lineId]));
      writeLineProgress(stationId, updated);
      return updated;
    });
    // Starting the first item starts the ticket, so the header still reads
    // COOKING and the server records when work began.
    if (ticketQueued && !lineProgress[lineId]) start(ticketId);
  }

  // Chime when a ticket appears that this board hasn't shown yet. The first
  // list for a station is the baseline (no chime for what was already there).
  const shownIds = useRef<Set<string> | null>(null);
  useEffect(() => {
    if (!tickets) {
      shownIds.current = null;
      return;
    }
    const previous = shownIds.current;
    shownIds.current = new Set(tickets.map((ticket) => ticket.id));
    if (previous && tickets.some((ticket) => !previous.has(ticket.id))) playChime();
  }, [tickets]);

  // Forget marks for lines that have left the board (ticket bumped or voided).
  useEffect(() => {
    if (!tickets) return;
    setLineProgressMap((current) => {
      const pruned = pruneLineProgress(
        current,
        tickets.flatMap((ticket) => ticket.lines.map((line) => line.id)),
      );
      if (Object.keys(pruned).length === Object.keys(current).length) return current;
      writeLineProgress(stationId, pruned);
      return pruned;
    });
  }, [tickets, stationId]);

  const ordered = tickets ? sortOldestFirst(tickets) : null;

  return (
    <div className="flex flex-1 flex-col">
      <KdsHeader activeMode="station" stationName={stationName} />

      {failed && lastUpdatedAt !== null && (
        <p role="status" data-testid="kds-reconnecting-notice" className="flex items-center gap-2 bg-ticket-ageing/15 px-4 py-2 text-sm font-medium text-ticket-ageing">
          <AlertTriangle className="size-4" aria-hidden="true" />
          Reconnecting - last updated {timeAgo(lastUpdatedAt, nowMs)}
        </p>
      )}
      {failed && lastUpdatedAt === null && (
        <p role="alert" data-testid="kds-load-failed-notice" className="flex items-center gap-2 bg-ticket-urgent/15 px-4 py-2 text-sm font-medium text-ticket-urgent">
          <AlertTriangle className="size-4" aria-hidden="true" />
          Couldn&apos;t reach the kitchen display service. Retrying.
        </p>
      )}

      {loading && (
        <div data-testid="kds-station-loading" className="grid grid-cols-[repeat(auto-fill,minmax(18rem,1fr))] gap-4 p-4">
          <Skeleton className="h-72" />
          <Skeleton className="h-72" />
          <Skeleton className="h-72" />
        </div>
      )}

      {!loading && ordered && ordered.length === 0 && (
        <div className="flex flex-1 flex-col items-center justify-center gap-2 p-8 text-center">
          <CheckCircle2 className="size-12 text-ticket-bumped" aria-hidden="true" />
          <p data-testid="kds-station-empty" className="font-headline text-2xl font-bold text-foreground uppercase">
            {stationName}
          </p>
          <p className="text-sm text-muted-foreground">No open tickets</p>
        </div>
      )}

      {!loading && ordered && ordered.length > 0 && (
        <div data-testid="kds-station-rail" className="grid flex-1 grid-cols-[repeat(auto-fill,minmax(18rem,1fr))] content-start items-start gap-4 p-4">
          {ordered.map((ticket) => (
            <TicketCard
              key={ticket.id}
              ticket={ticket}
              ageingThresholdMinutes={ageingThresholdMinutes}
              nowMs={nowMs}
              pending={pendingIds.has(ticket.id)}
              errorMessage={errors[ticket.id] ?? null}
              lineProgress={lineProgress}
              onTapLine={(lineId) => handleTapLine(ticket.id, lineId, ticket.status === "queued")}
              onStart={() => start(ticket.id)}
              onBump={() => bump(ticket.id)}
              onRecall={() => recall(ticket.id)}
              onRefire={() => refire(ticket.id)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
