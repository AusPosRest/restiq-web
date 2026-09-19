"use client";

// P6 Open & Held Orders (CAP-5). EXPERIENCE.md IA: "reachable from anywhere
// via a persistent nav icon; the outlet-wide alternative to the table map."
// Nested under the real src/app/pos/(shell)/ route group so it gets the
// persistent shift bar, same move story 2 made for /pos/shift (see
// wiki/features/pos-cashier-waiter.md's Reconciliation section).
//
// Reuses story 3's transferOrder action and TransferOwnershipDialog directly
// for "take over someone else's order" (stories.yaml story 6: "call story
// 3's transfer action directly for take-over - this screen is a list view
// over existing Order state, not a new ownership mechanism") - no second
// transfer dialog or endpoint here. "Resume" for the signed-in staff's own
// orders is just a link to the existing /pos/orders/[orderId] route (story
// 3's order-stub destination) - no separate resume endpoint either.
//
// TABBED BY ORIGIN (restiq-web#271): dine-in, counter, QR and kiosk orders
// each show a different column set (a QR order has guests, not a cashier; a
// kiosk order has no owner at all), so one shared row switches its cells on
// the selected tab rather than four near-duplicate tables. Polls every 15s
// via useLiveLoad, same as the live floor (issue #268), instead of a single
// usePosLoad fetch, so the list stays current without a manual refresh.
import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { PosApiError, transferOrder } from "../../api";
import { LoadErrorPanel, Skeleton } from "../../data-states";
import { useLiveLoad } from "../../use-live-pos-load";
import { TransferOwnershipDialog } from "../table-map/transfer-ownership-dialog";
import { formatMinor } from "../shift/shift-state";
import {
  elapsedLabel,
  filterByTab,
  ABANDONED_AFTER_MINUTES,
  isAbandoned,
  isOwnOrder,
  KITCHEN_LABEL,
  OPEN_ORDER_STATUS_LABEL,
  ORDER_TABS,
  ORIGIN_LABEL,
  originRef,
  serverLabel,
  summarize,
  tabCounts,
  toOpenOrderEntry,
  type OpenOrderEntry,
  type RawOpenOrder,
  type TabKey,
} from "./open-orders-state";

const POLL_MS = 15000;

const TAB_DESCRIPTION: Record<TabKey, string> = {
  all: "Every open order. The origin badge shows where it came from.",
  dine_in: "Staff-opened table orders. One server owns each; transfer to change hands.",
  counter: "Walk-up orders rung at the till. Token number, one cashier.",
  qr: "Guests ordering from their phone at a table. Unclaimed until a server takes over.",
  kiosk: "Self-service kiosk orders. No staff owner - watch for Ready to hand over.",
};

export function OpenOrdersScreen({ outletId, currentStaffId }: Readonly<{ outletId: string; currentStaffId: string }>) {
  const { loading, failed, data, reload } = useLiveLoad<RawOpenOrder[]>(`outlets/${outletId}/orders`, POLL_MS);

  if (loading) return <LoadingShell />;
  if (failed || !data) {
    return <LoadErrorPanel testId="open-orders-error" message="Couldn't load open orders." onRetry={reload} />;
  }
  return <OpenOrdersLoaded orders={data.map(toOpenOrderEntry)} currentStaffId={currentStaffId} onReload={reload} />;
}

function OpenOrdersLoaded({
  orders,
  currentStaffId,
  onReload,
}: Readonly<{ orders: OpenOrderEntry[]; currentStaffId: string; onReload: () => void }>) {
  const router = useRouter();
  const [tab, setTab] = useState<TabKey>("all");
  const [showAbandoned, setShowAbandoned] = useState(false);
  const [pendingTransfer, setPendingTransfer] = useState<{ orderId: string; label: string; ownerName: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const now = new Date();
  const abandonedCount = orders.filter((order) => isAbandoned(order, now)).length;
  const visible = orders.filter((order) => showAbandoned || !isAbandoned(order, now));
  const counts = tabCounts(visible);
  const tabOrders = filterByTab(visible, tab);
  const activeTab = ORDER_TABS.find((t) => t.key === tab) ?? ORDER_TABS[0];

  function handleTakeOver(order: OpenOrderEntry) {
    setActionError(null);
    if (order.ownerStaffId === null) {
      // Nobody owns it yet - taking it over IS the action, no confirmation dialog (mirrors table-map.tsx's unclaimed tap).
      setBusy(true);
      transferOrder(order.id, currentStaffId)
        .then(() => router.push(`/pos/orders/${order.id}`))
        .catch((error: unknown) => setActionError(error instanceof PosApiError ? error.message : "Couldn't take over this order."))
        .finally(() => setBusy(false));
      return;
    }
    setPendingTransfer({ orderId: order.id, label: originRef(order), ownerName: order.ownerName || "another staff member" });
  }

  function handleTransferConfirm(reason: string) {
    if (!pendingTransfer) return;
    setBusy(true);
    transferOrder(pendingTransfer.orderId, currentStaffId, reason || undefined)
      .then(() => {
        setPendingTransfer(null);
        router.push(`/pos/orders/${pendingTransfer.orderId}`);
      })
      .catch((error: unknown) => setActionError(error instanceof PosApiError ? error.message : "Couldn't transfer this order."))
      .finally(() => setBusy(false));
  }

  return (
    <div data-testid="open-orders" className="flex min-h-0 flex-1 flex-col gap-6">
      <header className="flex items-center justify-between">
        <h1 className="font-headline text-2xl font-semibold">Open &amp; held orders</h1>
        <button
          type="button"
          data-testid="open-orders-refresh"
          onClick={onReload}
          className="rounded-md border border-border px-3 py-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground hover:bg-accent hover:text-accent-foreground"
        >
          Refresh
        </button>
      </header>

      {actionError && (
        <div
          role="alert"
          data-testid="open-orders-action-error"
          className="rounded-lg border border-status-alert/40 bg-card px-4 py-3 text-sm text-status-alert"
        >
          {actionError}{" "}
          <button type="button" className="underline" onClick={() => setActionError(null)}>
            Dismiss
          </button>
        </div>
      )}

      {orders.length === 0 ? (
        <EmptyState />
      ) : (
        <>
          <div role="tablist" className="flex gap-2 overflow-x-auto">
            {ORDER_TABS.map((t) => (
              <button
                key={t.key}
                type="button"
                role="tab"
                aria-selected={tab === t.key}
                data-testid={`orders-tab-${t.key}`}
                onClick={() => setTab(t.key)}
                className={`shrink-0 rounded-md px-3 py-1.5 text-sm font-semibold ${
                  tab === t.key ? "bg-primary text-primary-foreground" : "border border-border text-muted-foreground hover:bg-accent"
                }`}
              >
                {t.label} ({counts[t.key]})
              </button>
            ))}
          </div>
          <p data-testid="orders-tab-desc" className="text-sm text-muted-foreground">
            {TAB_DESCRIPTION[tab]}
          </p>

          {abandonedCount > 0 && (
            <div
              data-testid="open-orders-abandoned"
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border/60 bg-card/50 px-4 py-2 text-sm text-muted-foreground"
            >
              <span>
                {abandonedCount} empty order{abandonedCount === 1 ? "" : "s"} open for 24h+ are hidden
              </span>
              <button
                type="button"
                data-testid="open-orders-show-abandoned"
                onClick={() => setShowAbandoned((prev) => !prev)}
                className="rounded-md border border-border px-2.5 py-1 text-xs font-semibold uppercase tracking-wider hover:bg-accent"
              >
                {showAbandoned ? "Hide abandoned" : "Show abandoned"}
              </button>
            </div>
          )}

          {tabOrders.length === 0 ? (
            <p data-testid="open-orders-tab-empty" className="text-sm text-muted-foreground">
              No {activeTab.label} orders open
            </p>
          ) : (
            <>
              <div data-testid="open-orders-scroll" className="min-h-0 flex-1 overflow-auto rounded-lg border border-border/40">
                <table className="w-full text-left text-sm">
                  <TableHead tab={tab} />
                  <tbody>
                    {tabOrders.map((order) => (
                      <OrderRow
                        key={order.id}
                        order={order}
                        tab={tab}
                        own={isOwnOrder(order, currentStaffId)}
                        currentStaffId={currentStaffId}
                        now={now}
                        busy={busy}
                        onTakeOver={() => handleTakeOver(order)}
                      />
                    ))}
                  </tbody>
                </table>
              </div>

              <footer data-testid="open-orders-summary" className="text-sm text-muted-foreground">
                {(() => {
                  const summary = summarize(tabOrders);
                  const count = `${summary.count} open order${summary.count === 1 ? "" : "s"}`;
                  return `${count} · ${formatMinor(summary.totalMinor)} in progress`;
                })()}
              </footer>
            </>
          )}
        </>
      )}

      {pendingTransfer && (
        <TransferOwnershipDialog
          open
          originLabel={pendingTransfer.label}
          ownerName={pendingTransfer.ownerName}
          busy={busy}
          onCancel={() => setPendingTransfer(null)}
          onConfirm={handleTransferConfirm}
        />
      )}
    </div>
  );
}

const COLUMNS: Record<TabKey, string[]> = {
  all: ["Origin", "Order", "Server", "Status", "Kitchen", "Age", "Items", "Total"],
  dine_in: ["Table", "Server", "Status", "Kitchen", "Age", "Items", "Total"],
  counter: ["Token", "Cashier", "Status", "Age", "Items", "Total"],
  qr: ["Table", "Guests", "Owner", "Kitchen", "Age", "Items", "Total"],
  kiosk: ["Token", "Status", "Kitchen", "Age", "Items", "Total"],
};

// Sticky on each th (not the thead) and the rule drawn as a shadow: the table is border-collapse, so a border on a sticky thead would scroll away.
const HEAD_CELL = "sticky top-0 z-10 bg-background px-4 py-3 shadow-[0_1px_0_0_var(--border)]";

function TableHead({ tab }: Readonly<{ tab: TabKey }>) {
  const hasAction = tab !== "kiosk";
  return (
    <thead className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
      <tr>
        {COLUMNS[tab].map((label) => (
          <th key={label} className={HEAD_CELL}>
            {label}
          </th>
        ))}
        {hasAction && <th className={HEAD_CELL} />}
      </tr>
    </thead>
  );
}

function OrderRow({
  order,
  tab,
  own,
  currentStaffId,
  now,
  busy,
  onTakeOver,
}: Readonly<{
  order: OpenOrderEntry;
  tab: TabKey;
  own: boolean;
  currentStaffId: string;
  now: Date;
  busy: boolean;
  onTakeOver: () => void;
}>) {
  const aged = agedMinutes(order, now) >= ABANDONED_AFTER_MINUTES;
  const server = serverLabel(order, currentStaffId);
  const serverClass = order.ownerStaffId === null ? "text-status-reserved" : "";
  const tokenText = order.tokenNumber !== null ? `#${order.tokenNumber}` : "-";
  const kitchenText = KITCHEN_LABEL[order.kitchenState ?? "none"];

  return (
    <tr data-testid={`open-order-${order.id}`} className="border-b border-border/20 last:border-0">
      {tab === "all" && (
        <td className="px-4 py-3">
          <span data-testid={`open-order-origin-${order.id}`} className="rounded-full border border-border px-2 py-0.5 text-xs font-semibold">
            {ORIGIN_LABEL[order.origin]}
          </span>
        </td>
      )}
      {tab === "all" && <td className="px-4 py-3 font-medium">{originRef(order)}</td>}
      {(tab === "dine_in" || tab === "qr") && <td className="px-4 py-3 font-medium">{order.tableLabel ?? "?"}</td>}
      {(tab === "counter" || tab === "kiosk") && <td className="px-4 py-3 font-medium tabular-nums">{tokenText}</td>}
      {tab === "qr" && <td className="px-4 py-3">{order.guestNames.length > 0 ? order.guestNames.join(", ") : "-"}</td>}
      {tab !== "kiosk" && <td className={`px-4 py-3 ${serverClass}`}>{server}</td>}
      {tab !== "qr" && <td className="px-4 py-3">{OPEN_ORDER_STATUS_LABEL[order.status]}</td>}
      {tab !== "counter" && <td className="px-4 py-3">{kitchenText}</td>}
      <td className={`px-4 py-3 tabular-nums ${aged ? "text-status-alert" : ""}`}>{elapsedLabel(order.openedAt, now)}</td>
      <td className="px-4 py-3 tabular-nums">{order.itemCount}</td>
      <td className="px-4 py-3 tabular-nums">{formatMinor(order.totalMinor)}</td>
      {tab !== "kiosk" && (
        <td className="px-4 py-3 text-right">
          {order.origin === "kiosk" ? null : own ? (
            <Button asChild size="sm" data-testid={`open-order-resume-${order.id}`}>
              <Link href={`/pos/orders/${order.id}`}>Resume</Link>
            </Button>
          ) : (
            <Button variant="outline" size="sm" disabled={busy} data-testid={`open-order-take-over-${order.id}`} onClick={onTakeOver}>
              Take over
            </Button>
          )}
        </td>
      )}
    </tr>
  );
}

function agedMinutes(order: OpenOrderEntry, now: Date): number {
  return Math.max(0, Math.floor((now.getTime() - new Date(order.openedAt).getTime()) / 60000));
}

function EmptyState() {
  return (
    <div
      data-testid="open-orders-empty"
      className="flex flex-1 flex-col items-center justify-center rounded-lg border border-dashed border-border/60 bg-card/50 px-8 py-16 text-center"
    >
      <p className="font-headline text-lg font-medium">No open orders</p>
      <p className="mt-2 max-w-md text-sm text-muted-foreground">Every table and counter order in this outlet is settled right now.</p>
    </div>
  );
}

function LoadingShell() {
  return (
    <div data-testid="open-orders-loading" className="flex flex-1 flex-col gap-4">
      <Skeleton className="h-8 w-64" />
      <Skeleton className="h-64 w-full rounded-lg" />
    </div>
  );
}
