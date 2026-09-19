"use client";

// P? Table quick panel (issue #268): tapping a floor tile opens this instead
// of always jumping to the full order screen. Reuses the same order+menu
// read/join order-taking-view.tsx already established (usePosLoad + the
// real RawOrder/PosMenuView wire shapes, toOrderView doing the item/variant
// name join) - no new fetch shape invented here.
import { useEffect, type JSX } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { LoadErrorPanel, Skeleton } from "../../data-states";
import { toOrderView, type PosMenuView, type RawOrder } from "../../orders/[orderId]/order-taking-state";
import { usePosLoad } from "../../use-pos-load";
import { formatMinor } from "../shift/shift-state";
import { FLOOR_TILE_STATE_LABEL, formatElapsed, type FloorTile, type FloorTileState } from "./live-floor-state";

export interface TableQuickPanelProps {
  tile: FloorTile;
  busy: boolean;
  onClose: () => void;
  onStart: () => void;
  onOpen: () => void;
  onTakeOver: () => void;
  onMarkServed?: () => void;
  /** Only passed for an owned, unsent order with no items - frees the table. */
  onRelease?: () => void;
}

/** Color is never the only signal - FLOOR_TILE_STATE_LABEL's text always renders alongside this. */
const STATE_TEXT_CLASS: Record<FloorTileState, string> = {
  available: "text-status-available",
  open: "text-status-occupied",
  in_kitchen: "text-status-occupied",
  ready: "text-status-available",
  served: "text-status-occupied",
  unclaimed: "text-status-reserved",
};

export function TableQuickPanel(props: Readonly<TableQuickPanelProps>): JSX.Element {
  const { tile, busy, onClose, onStart, onOpen, onTakeOver, onMarkServed, onRelease } = props;

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  return (
    <>
      {/* Decorative dim overlay on phones only - Escape/quick-panel-close is the accessible way to dismiss, so this stays out of the tab order. */}
      <button
        type="button"
        aria-hidden="true"
        tabIndex={-1}
        data-testid="quick-panel-backdrop"
        onClick={onClose}
        className="fixed inset-0 z-30 bg-black/50 md:hidden"
      />
      <aside
        aria-label={`Table ${tile.table.label}`}
        data-testid="table-quick-panel"
        className="fixed inset-x-0 bottom-0 z-40 flex max-h-[85dvh] flex-col overflow-y-auto rounded-t-2xl border-t border-border bg-card pb-[env(safe-area-inset-bottom)] md:static md:z-auto md:max-h-none md:w-80 md:shrink-0 md:rounded-none md:border-l md:border-t-0"
      >
        <header className="flex items-start justify-between gap-3 border-b border-border/60 p-4">
          <div>
            <h2 data-testid="quick-panel-title" className="font-headline text-lg font-bold text-foreground">
              Table {tile.table.label}
            </h2>
            <p className="text-sm text-muted-foreground">{tile.table.seatCapacity} seats</p>
            <div className="mt-2 flex items-center gap-2">
              <span className={`font-label text-xs font-semibold uppercase tracking-wider ${STATE_TEXT_CLASS[tile.state]}`}>
                {FLOOR_TILE_STATE_LABEL[tile.state]}
              </span>
              {tile.elapsedMinutes !== null && <span className="text-xs text-muted-foreground">{formatElapsed(tile.elapsedMinutes)}</span>}
            </div>
          </div>
          <button
            type="button"
            aria-label="Close table panel"
            data-testid="quick-panel-close"
            onClick={onClose}
            className="rounded-md p-2 text-muted-foreground hover:bg-accent hover:text-foreground"
          >
            <X className="size-5" aria-hidden="true" />
          </button>
        </header>

        <div className="flex-1 p-4">
          {tile.orderId === null ? (
            <p data-testid="quick-panel-empty" className="text-sm text-muted-foreground">
              Empty table - {tile.table.seatCapacity} seats
            </p>
          ) : (
            <QuickPanelOrder orderId={tile.orderId} />
          )}
        </div>

        <QuickPanelFooter tile={tile} busy={busy} onStart={onStart} onOpen={onOpen} onTakeOver={onTakeOver} onMarkServed={onMarkServed} onRelease={onRelease} />
      </aside>
    </>
  );
}

function QuickPanelOrder({ orderId }: Readonly<{ orderId: string }>) {
  const orderLoad = usePosLoad<RawOrder>(`orders/${orderId}`);
  const menuLoad = usePosLoad<PosMenuView>("menu");

  if (orderLoad.loading || menuLoad.loading) {
    return (
      <div className="flex flex-col gap-2" data-testid="quick-panel-loading">
        <Skeleton className="h-5 w-full" />
        <Skeleton className="h-5 w-full" />
        <Skeleton className="h-5 w-2/3" />
      </div>
    );
  }
  if (orderLoad.failed || !orderLoad.data) {
    return <LoadErrorPanel testId="quick-panel-order-error" message="Couldn't load this order." onRetry={orderLoad.retry} />;
  }
  if (menuLoad.failed || !menuLoad.data) {
    return <LoadErrorPanel testId="quick-panel-menu-error" message="Couldn't load the menu." onRetry={menuLoad.retry} />;
  }

  const currency = menuLoad.data.currency;
  const order = toOrderView(orderLoad.data, menuLoad.data);
  if (order.lines.length === 0) {
    return (
      <p data-testid="quick-panel-empty" className="text-sm text-muted-foreground">
        No items yet
      </p>
    );
  }

  return (
    <div>
      <ul data-testid="quick-panel-lines" className="flex flex-col gap-3">
        {order.lines.map((line) => (
          <li key={line.id} className="flex items-start justify-between gap-2 text-sm">
            <div>
              <p className="text-foreground">
                {line.quantity} x {line.itemName}
              </p>
              {line.modifiers.length > 0 && (
                <p className="text-xs text-muted-foreground">{line.modifiers.map((modifier) => modifier.name).join(", ")}</p>
              )}
            </div>
            <span className="shrink-0 tabular-nums text-foreground">{formatMinor(line.lineTotalMinor, currency)}</span>
          </li>
        ))}
      </ul>
      <p data-testid="quick-panel-total" className="mt-4 flex items-center justify-between border-t border-border/60 pt-3 text-sm font-semibold text-foreground">
        <span>Total</span>
        <span className="tabular-nums">{formatMinor(order.totalMinor, currency)}</span>
      </p>
    </div>
  );
}

function QuickPanelFooter({
  tile,
  busy,
  onStart,
  onOpen,
  onTakeOver,
  onMarkServed,
  onRelease,
}: Readonly<{
  tile: FloorTile;
  busy: boolean;
  onStart: () => void;
  onOpen: () => void;
  onTakeOver: () => void;
  onMarkServed?: () => void;
  onRelease?: () => void;
}>) {
  const base =
    tile.state === "available"
      ? { testId: "quick-panel-start", label: "Start order", onClick: onStart }
      : tile.isMine
        ? { testId: "quick-panel-open", label: "Open order", onClick: onOpen }
        : { testId: "quick-panel-takeover", label: "Take over", onClick: onTakeOver };
  const showServed = tile.state === "ready" && onMarkServed !== undefined;

  return (
    <footer className="flex flex-col gap-2 border-t border-border/60 p-4">
      {showServed && (
        <Button data-testid="quick-panel-served" disabled={busy} onClick={onMarkServed} className="min-h-11 w-full">
          Mark served
        </Button>
      )}
      <Button data-testid={base.testId} variant={showServed ? "secondary" : "default"} disabled={busy} onClick={base.onClick} className="min-h-11 w-full">
        {base.label}
      </Button>
      {onRelease && (
        <Button data-testid="quick-panel-release" variant="outline" disabled={busy} onClick={onRelease} className="min-h-11 w-full">
          Release table
        </Button>
      )}
    </footer>
  );
}
