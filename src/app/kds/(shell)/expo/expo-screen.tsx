"use client";

// K2 Expo View (CAP-3, issue #70) - per-order consolidation across stations
// plus the Waiting-On sidebar. Copies K1's shell exactly (issue #66's
// documented convention for K2-K4): the 5s poll (use-expo-board.ts) plus the
// shared 1s "now" tick so every clock on screen keeps moving between polls,
// and the same reconnecting-notice/skeleton/empty-state shapes as
// station-queue-screen.tsx - one board, never blank-and-repaint.
//
// Issue #282: the board is the hand-off. "Ready to serve" (every station
// bumped, longest-waiting first, each with a SERVE button) sits above
// "Cooking"; served orders drop off. A chime sounds when an order becomes
// ready (the first list is the baseline, so opening the screen never chimes).
import { useCallback, useEffect, useMemo, useRef } from "react";
import { AlertTriangle } from "lucide-react";
import { useKdsOutlet } from "../../kds-outlet-context";
import { useNow } from "../../use-now";
import { KdsHeader } from "../kds-header";
import { Skeleton } from "../../data-states";
import { listStations, type StationView } from "../../api";
import { playChime } from "../../kds-sound";
import { useKdsLoad } from "../../use-kds-load";
import { useTicketActions } from "../station/use-ticket-actions";
import { readAllLineProgress } from "../station/line-progress";
import { useExpoBoard } from "./use-expo-board";
import { buildWaitingOnEntries, splitExpoOrders } from "./expo-state";
import { ExpoOrderRow } from "./expo-order-row";
import { WaitingOnPanel } from "./waiting-on-panel";

/** Seconds/minutes-ago phrasing - identical to station-queue-screen.tsx's `timeAgo`. */
function timeAgo(lastUpdatedAt: number, nowMs: number): string {
  const seconds = Math.max(0, Math.floor((nowMs - lastUpdatedAt) / 1000));
  if (seconds < 60) return `${seconds}s ago`;
  return `${Math.floor(seconds / 60)}m ${seconds % 60}s ago`;
}

const DEFAULT_AGEING_THRESHOLD_MINUTES = 10;
const GRID = "grid grid-cols-[repeat(auto-fill,minmax(19rem,1fr))] items-start gap-4";

export function ExpoScreen() {
  const outlet = useKdsOutlet();
  const nowMs = useNow();

  // Same station lookup as station-queue-screen.tsx, but here it drives
  // every order row's ageing clock (each ticket ages against its own
  // station's threshold) instead of a single station's.
  const loadStations = useCallback(() => listStations(outlet.id), [outlet.id]);
  const { data: stations } = useKdsLoad(`outlets/${outlet.id}/stations`, loadStations);
  const ageingThresholdMinutesFor = useCallback(
    (stationId: string | null): number => {
      const station = stationId ? stations?.find((s: StationView) => s.id === stationId) : undefined;
      return station?.ageingThresholdMinutes ?? DEFAULT_AGEING_THRESHOLD_MINUTES;
    },
    [stations],
  );

  const { loading, orders, failed, lastUpdatedAt, refresh, hide, unhide } = useExpoBoard(outlet.id);
  const { pendingIds, errors, serve } = useTicketActions(refresh, { onServe: hide, onServeFailed: unhide });
  const { ready, cooking } = useMemo(() => splitExpoOrders(orders ?? []), [orders]);
  const waitingOn = orders ? buildWaitingOnEntries(orders) : [];
  // The cook's per-item marks live in this browser's localStorage, written by
  // the station screens (issue #287). ponytail: read on every render - the
  // board already re-renders on the 1s tick, so a few small JSON reads beat a
  // storage-event subscription. A station on another device shows no marks.
  const lineProgress = readAllLineProgress();

  // Chime when an order newly becomes ready to serve.
  const readyIds = useRef<Set<string> | null>(null);
  useEffect(() => {
    if (!orders) {
      readyIds.current = null;
      return;
    }
    const previous = readyIds.current;
    readyIds.current = new Set(ready.map((order) => order.orderId));
    if (previous && ready.some((order) => !previous.has(order.orderId))) playChime();
  }, [orders, ready]);

  const empty = ready.length === 0 && cooking.length === 0;

  return (
    <div className="flex flex-1 flex-col">
      <KdsHeader activeMode="expo" />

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
        <div data-testid="kds-expo-loading" className={`${GRID} p-4`}>
          <Skeleton className="h-72" />
          <Skeleton className="h-72" />
          <Skeleton className="h-72" />
        </div>
      )}

      {!loading && orders && empty && (
        <div className="flex flex-1 flex-col items-center justify-center gap-2 p-8 text-center">
          <p data-testid="kds-expo-empty" className="font-headline text-2xl font-bold text-foreground uppercase">
            Expo
          </p>
          <p className="text-sm text-muted-foreground">No open orders</p>
        </div>
      )}

      {!loading && orders && !empty && (
        // Below md (issue #232) the Waiting-on panel stacks under the board; from md it sits beside it.
        <div className="flex flex-1 flex-col md:flex-row md:items-start">
          <div data-testid="kds-expo-rail" className="flex min-w-0 flex-1 flex-col gap-6 p-4">
            {ready.length > 0 && (
              <section aria-labelledby="kds-expo-ready-title" data-testid="kds-expo-ready">
                <h2 id="kds-expo-ready-title" className="mb-3 flex items-center gap-2 text-sm font-bold tracking-wide text-ticket-bumped uppercase">
                  Ready to serve
                  <span className="rounded-full bg-ticket-bumped/20 px-2 py-0.5 text-xs tabular-nums">{ready.length}</span>
                </h2>
                <div className={GRID}>
                  {ready.map((order) => (
                    <ExpoOrderRow
                      key={order.orderId}
                      order={order}
                      ageingThresholdMinutesFor={ageingThresholdMinutesFor}
                      nowMs={nowMs}
                      pending={pendingIds.has(order.orderId)}
                      errorMessage={errors[order.orderId] ?? null}
                      lineProgress={lineProgress}
                      onServe={() => serve(order.orderId)}
                    />
                  ))}
                </div>
              </section>
            )}
            {cooking.length > 0 && (
              <section aria-labelledby="kds-expo-cooking-title" data-testid="kds-expo-cooking">
                <h2 id="kds-expo-cooking-title" className="mb-3 flex items-center gap-2 text-sm font-bold tracking-wide text-muted-foreground uppercase">
                  Cooking
                  <span className="rounded-full bg-accent px-2 py-0.5 text-xs tabular-nums">{cooking.length}</span>
                </h2>
                <div className={GRID}>
                  {cooking.map((order) => (
                    <ExpoOrderRow key={order.orderId} order={order} ageingThresholdMinutesFor={ageingThresholdMinutesFor} nowMs={nowMs} lineProgress={lineProgress} />
                  ))}
                </div>
              </section>
            )}
          </div>
          <WaitingOnPanel entries={waitingOn} ageingThresholdMinutesFor={ageingThresholdMinutesFor} nowMs={nowMs} />
        </div>
      )}
    </div>
  );
}
