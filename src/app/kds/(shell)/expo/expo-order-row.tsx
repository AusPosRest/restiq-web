// ExpoOrderRow (DESIGN.md) - one order re-consolidated across every station
// it touched (SPEC CAP-3: "an order with tickets on two stations shows as
// one expo entry whose per-station readiness is visible"). Reuses K1's
// ageing frame/elapsed-clock/order-type/ticket-number logic (station-queue-
// state.ts) rather than re-deriving it - this row's own ageing clock is just
// `ageingLevel` run against the order's oldest still-queued ticket instead
// of a single ticket's.
//
// Issue #282: a fully ready order shows how long it has been waiting and a big
// SERVE button (the hand-off); a cooking order shows its ageing clock and
// "X of Y ready". The card has no width of its own - the board's grid sizes it.
//
// A station chip's readiness is the real `ExpoStationEntryView.ready` flag
// (every ticket at that station bumped) - there is no per-item ready state
// in the API, so an item's row never claims a state finer than its
// station's. Color never stands alone here either (EXPERIENCE.md
// Accessibility Floor): "Ready"/"Cooking" is always the word on the chip,
// green/amber is the reinforcement, not the only signal.
import { CheckCircle2, Check, Clock, Flame, ShoppingBag, UtensilsCrossed } from "lucide-react";
import type { LineProgressMap } from "../station/line-progress";
import { ageingLevel, formatElapsed, orderTypeLabel, ticketDisplayNumber } from "../station/station-queue-state";
import { LEVEL_STYLE } from "../station/ticket-card";
import { itemProgress, oldestUnbumpedTicket, readyProgress, readySince, rollUpItems } from "./expo-state";
import type { ExpoOrderView } from "../../api";

export function ExpoOrderRow({
  order,
  ageingThresholdMinutesFor,
  nowMs,
  pending = false,
  errorMessage = null,
  lineProgress = {},
  onServe,
}: Readonly<{
  order: ExpoOrderView;
  /** Resolves a station id (or null, the unrouted grouping) to its configured ageing threshold - same `?? 10` defensive default station-queue-screen.tsx uses. */
  ageingThresholdMinutesFor: (stationId: string | null) => number;
  nowMs: number;
  pending?: boolean;
  errorMessage?: string | null;
  /** The cook's per-item marks from the station screens on this browser (issue #288); {} when there are none. */
  lineProgress?: LineProgressMap;
  /** Marks the order served. Only rendered as a button once every station is ready. */
  onServe?: () => void;
}>) {
  const oldest = oldestUnbumpedTicket(order);
  const level = oldest ? ageingLevel(oldest.firedAt, ageingThresholdMinutesFor(oldest.stationId), nowMs) : null;
  const style = LEVEL_STYLE[level ?? "new"];
  const { ready, total } = readyProgress(order);
  const allReady = total > 0 && ready === total;
  const waitingSince = allReady ? readySince(order) : null;
  const TypeIcon = order.tableLabel ? UtensilsCrossed : ShoppingBag;
  // Issue #288: every item on every station marked done by a cook, but the
  // ticket not yet sent to Expo - expo says so rather than leaving the row
  // looking untouched.
  const allItems = order.stations.flatMap((station) => rollUpItems(station.tickets));
  const allItemsDone = !allReady && allItems.length > 0 && allItems.every((item) => itemProgress(item.lineIds, lineProgress) === "done");

  return (
    <article
      data-testid={`kds-expo-order-${order.orderId}`}
      data-ready={allReady}
      className={`flex flex-col overflow-hidden rounded-xl border-2 bg-card ${allReady ? "border-ticket-bumped" : style.frame}`}
    >
      <header className={`flex items-start justify-between gap-3 px-4 py-3 ${allReady ? "bg-ticket-bumped/20" : style.band}`}>
        <div className="min-w-0">
          <p data-testid={`kds-expo-order-${order.orderId}-number`} className="font-headline text-2xl leading-none font-bold text-foreground">
            {ticketDisplayNumber(order)}
          </p>
          <p className="mt-1.5 flex items-center gap-1.5 text-sm text-muted-foreground">
            <TypeIcon className="size-4" aria-hidden="true" />
            {orderTypeLabel(order)}
          </p>
        </div>
        {oldest ? (
          <div className="text-right">
            <p data-testid={`kds-expo-order-${order.orderId}-elapsed`} className={`font-headline text-4xl leading-none font-bold tabular-nums ${style.text}`}>
              {formatElapsed(oldest.firedAt, nowMs)}
            </p>
            {level === "urgent" && <p className="mt-1.5 text-xs font-bold tracking-widest text-ticket-urgent">LATE</p>}
          </div>
        ) : (
          <p data-testid={`kds-expo-order-${order.orderId}-elapsed`} className="flex items-center gap-1.5 text-right font-headline text-2xl leading-none font-bold text-ticket-bumped">
            <CheckCircle2 className="size-5" aria-hidden="true" />
            Ready
            {waitingSince && <span className="tabular-nums"> {formatElapsed(waitingSince, nowMs)}</span>}
          </p>
        )}
      </header>

      <div className="flex-1 space-y-4 px-4 py-4">
        {order.stations.map((station) => {
          const stationKey = station.stationId ?? "unrouted";
          const items = rollUpItems(station.tickets);
          return (
            <div key={stationKey} data-testid={`kds-expo-order-${order.orderId}-station-${stationKey}`}>
              <p
                data-testid={`kds-expo-order-${order.orderId}-station-${stationKey}-chip`}
                data-ready={station.ready}
                className={`mb-2 flex items-center gap-1.5 text-xs font-bold tracking-wide uppercase ${station.ready ? "text-ticket-bumped" : "text-muted-foreground"}`}
              >
                {station.ready ? <CheckCircle2 className="size-4" aria-hidden="true" /> : <Clock className="size-4" aria-hidden="true" />}
                {station.stationName ?? "Unrouted"} - {station.ready ? "Ready" : "Cooking"}
              </p>
              <ul className="space-y-1.5">
                {items.map((item) => {
                  const progress = itemProgress(item.lineIds, lineProgress);
                  return (
                    <li
                      key={item.key}
                      data-testid={`kds-expo-order-${order.orderId}-item-${item.key}`}
                      data-progress={progress}
                      className={`flex items-baseline gap-3 text-lg text-foreground ${progress === "done" ? "opacity-60" : ""}`}
                    >
                      <span className="min-w-6 text-center font-headline font-bold tabular-nums">{item.quantity}</span>
                      <span className="flex-1 font-semibold">
                        {item.itemName}
                        {item.variantName ? ` (${item.variantName})` : ""}
                      </span>
                      {progress !== "waiting" && (
                        <span
                          data-testid={`kds-expo-order-${order.orderId}-item-${item.key}-progress`}
                          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-bold tracking-wide ${
                            progress === "done" ? "bg-ticket-bumped/20 text-ticket-bumped" : "bg-primary/20 text-primary"
                          }`}
                        >
                          {progress === "done" ? <Check className="size-3.5" aria-hidden="true" /> : <Flame className="size-3.5" aria-hidden="true" />}
                          {progress === "done" ? "DONE" : "COOKING"}
                        </span>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </div>

      {allItemsDone && (
        <p data-testid={`kds-expo-order-${order.orderId}-items-done`} className="flex items-center gap-1.5 px-4 pb-1 text-sm font-bold text-ticket-bumped">
          <CheckCircle2 className="size-4" aria-hidden="true" />
          All items done
        </p>
      )}

      <p data-testid={`kds-expo-order-${order.orderId}-progress`} className={`px-4 pb-3 text-sm font-semibold ${allReady ? "text-ticket-bumped" : "text-muted-foreground"}`}>
        {ready} of {total} ready
      </p>

      {errorMessage && (
        <p role="alert" data-testid={`kds-expo-order-${order.orderId}-error`} className="px-4 pb-2 text-sm font-medium text-ticket-urgent">
          {errorMessage} - retrying
        </p>
      )}

      {allReady && onServe && (
        <div className="p-3 pt-0">
          <button
            type="button"
            data-testid={`kds-expo-order-${order.orderId}-serve`}
            disabled={pending}
            onClick={onServe}
            className="flex min-h-16 w-full items-center justify-center gap-2 rounded-xl bg-ticket-bumped text-xl font-bold text-black transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            <Check className="size-6" aria-hidden="true" />
            SERVE
          </button>
        </div>
      )}
    </article>
  );
}
