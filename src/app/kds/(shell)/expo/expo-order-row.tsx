// ExpoOrderRow (DESIGN.md) - one order re-consolidated across every station
// it touched (SPEC CAP-3: "an order with tickets on two stations shows as
// one expo entry whose per-station readiness is visible").
//
// Issue #284: Expo shows STATUS only - Cooking or Ready - with no clocks and
// no ageing colours. A stale or stuck order used to read "11143:39 LATE" in
// red, which only alarms staff; the ageing clocks live on the station board,
// where cooks work the queue. Issue #282: a fully ready order gets a big
// SERVE button (the hand-off). The card has no width of its own - the board's
// grid sizes it.
//
// A station chip's readiness is the real `ExpoStationEntryView.ready` flag
// (every ticket at that station bumped) - there is no per-item ready state
// in the API, so an item's row never claims a state finer than its
// station's. Color never stands alone here either (EXPERIENCE.md
// Accessibility Floor): "Ready"/"Cooking" is always the word on the chip,
// green is the reinforcement, not the only signal.
import { CheckCircle2, Check, Clock, Flame, ShoppingBag, UtensilsCrossed } from "lucide-react";
import type { LineProgressMap } from "../station/line-progress";
import { orderTypeLabel, ticketDisplayNumber } from "../station/station-queue-state";
import { itemProgress, readyProgress, rollUpItems } from "./expo-state";
import type { ExpoOrderView } from "../../api";

export function ExpoOrderRow({
  order,
  pending = false,
  errorMessage = null,
  lineProgress = {},
  onServe,
}: Readonly<{
  order: ExpoOrderView;
  pending?: boolean;
  errorMessage?: string | null;
  /** The cook's per-item marks from the station screens on this browser (issue #288); {} when there are none. */
  lineProgress?: LineProgressMap;
  /** Marks the order served. Only rendered as a button once every station is ready. */
  onServe?: () => void;
}>) {
  const { ready, total } = readyProgress(order);
  const allReady = total > 0 && ready === total;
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
      className={`flex flex-col overflow-hidden rounded-xl border-2 bg-card ${allReady ? "border-ticket-bumped" : "border-border"}`}
    >
      <header className={`flex items-start justify-between gap-3 px-4 py-3 ${allReady ? "bg-ticket-bumped/20" : "bg-accent/40"}`}>
        <div className="min-w-0">
          <p data-testid={`kds-expo-order-${order.orderId}-number`} className="font-headline text-2xl leading-none font-bold text-foreground">
            {ticketDisplayNumber(order)}
          </p>
          <p className="mt-1.5 flex items-center gap-1.5 text-sm text-muted-foreground">
            <TypeIcon className="size-4" aria-hidden="true" />
            {orderTypeLabel(order)}
          </p>
        </div>
        <p
          data-testid={`kds-expo-order-${order.orderId}-status`}
          className={`flex items-center gap-1.5 font-headline text-2xl leading-none font-bold ${allReady ? "text-ticket-bumped" : "text-muted-foreground"}`}
        >
          {allReady ? <CheckCircle2 className="size-5" aria-hidden="true" /> : <Clock className="size-5" aria-hidden="true" />}
          {allReady ? "Ready" : "Cooking"}
        </p>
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
                      {item.comboName && <span className="text-xs font-semibold uppercase text-primary">{item.comboName}</span>}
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
        <p role="alert" data-testid={`kds-expo-order-${order.orderId}-error`} className="px-4 pb-2 text-sm font-medium text-foreground">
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
