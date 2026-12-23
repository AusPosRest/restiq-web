"use client";

// P2 Table Map View (CAP-2). EXPERIENCE.md IA: "Table Map -> P2 - tap an
// empty table to start an order, tap an occupied one to open it". Empty-shift
// state renders the floor as-is, no promotional empty state (EXPERIENCE.md
// State Patterns).
//
// Also links to /pos/open-orders (CAP-5, story 6): the table map still isn't
// nested under src/app/pos/(shell)/ (a known gap - see
// wiki/features/pos-cashier-waiter.md's Integration points), so it doesn't
// get the shell's persistent shift-bar nav. Without this link, Open & Held
// Orders would only be reachable from the shell's other pages, not from the
// table map itself - EXPERIENCE.md's IA calls it reachable "from anywhere".
//
// Also links to /pos/counter (CAP-6, story 7): EXPERIENCE.md's real IA picks
// Table Map vs. QSR Counter at login by outlet capability, but nothing in
// this prototype's session model carries that capability yet (a pre-existing
// gap - src/app/pos/(shell)/page.tsx's placeholder still notes it). Same
// precedent as the Open Orders link above: a direct nav link is the concrete
// way to actually reach the counter screen today, rather than shipping a
// route nothing links to.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useRef, useState } from "react";
import { closeTableSession, startOrder, transferOrder, PosApiError } from "../api";
import { LoadErrorPanel, SavedDataNotice, Skeleton } from "../data-states";
import { useMenuRefresh } from "../use-menu-refresh";
import { usePosLoad } from "../use-pos-load";
import {
  deriveTapAction,
  groupTablesByFloor,
  TABLE_STATUS_LABEL,
  toTableMapEntry,
  type RawTableMapEntry,
  type TableMapEntry,
} from "./table-map-state";
import { PosHeader } from "../components/pos-header";
import { TableTile } from "./table-shape";
import { TransferOwnershipDialog } from "./transfer-ownership-dialog";
import { Button } from "@/components/ui/button";
import { VIEW_ONLY_MESSAGE } from "@/lib/api-messages";

// restiq-web#472: tables opened or closed on another tablet show up without pressing Refresh.
export const TABLE_MAP_REFRESH_MS = 10_000;

const LEGEND_STATUSES = ["empty", "occupied"] as const;

export function TableMap({
  outletId,
  currentStaffId,
  currentStaffName,
}: Readonly<{ outletId: string; currentStaffId: string; currentStaffName: string }>) {
  const { loading, failed, data, retry, refresh, savedAt } = usePosLoad<RawTableMapEntry[]>(`outlets/${outletId}/table-map`, { keepLast: true });

  if (loading) return <LoadingShell />;
  if (failed || !data) {
    return <LoadErrorPanel testId="table-map-error" message="Couldn't load the table map." onRetry={retry} />;
  }
  return (
    <TableMapLoaded
      data={data}
      outletId={outletId}
      currentStaffId={currentStaffId}
      currentStaffName={currentStaffName}
      onReload={retry}
      onRefresh={refresh}
      savedAt={savedAt}
    />
  );
}

function TableMapLoaded({
  data,
  outletId,
  currentStaffId,
  currentStaffName,
  onReload,
  onRefresh,
  savedAt,
}: Readonly<{
  data: RawTableMapEntry[];
  outletId: string;
  currentStaffId: string;
  currentStaffName: string;
  onReload: () => void;
  onRefresh: () => Promise<void>;
  savedAt: number | null;
}>) {
  const router = useRouter();
  const [tables, setTables] = useState(() => data.map(toTableMapEntry));
  // restiq-web#472: a background refresh lands as new `data` without a remount; adopt it during render.
  const [seenData, setSeenData] = useState(data);
  if (seenData !== data) {
    setSeenData(data);
    setTables(data.map(toTableMapEntry));
  }
  const [pendingTransfer, setPendingTransfer] = useState<{ tableId: string; orderId: string; tableLabel: string; ownerName: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [confirmingReset, setConfirmingReset] = useState<TableMapEntry | null>(null);

  // restiq-web#472: hold off while a dialog is open or an action is running, and never stack requests.
  const refreshing = useRef(false);
  const paused = busy || pendingTransfer !== null;
  const poll = useCallback(() => {
    if (paused || refreshing.current) return;
    refreshing.current = true;
    void onRefresh().finally(() => {
      refreshing.current = false;
    });
  }, [paused, onRefresh]);
  useMenuRefresh(poll, TABLE_MAP_REFRESH_MS);

  const groups = groupTablesByFloor(tables);

  function handleTap(tableId: string) {
    const table = tables.find((t) => t.id === tableId);
    if (!table) return;
    setActionError(null);
    const action = deriveTapAction(table, currentStaffId);
    // restiq-web#610: opening an order to look at it still works; starting or taking one over does not.
    if (savedAt !== null && action.type !== "open_order") {
      setActionError(VIEW_ONLY_MESSAGE);
      return;
    }

    if (action.type === "start_order") {
      setBusy(true);
      startOrder(outletId, tableId)
        .then((order) => {
          setTables((prev) => prev.map((t) => (t.id === tableId ? { ...t, status: "occupied", order: { id: order.id, ownerStaffId: order.ownerId, ownerName: order.ownerName ?? null } } : t)));
          router.push(`/pos/orders?orderId=${encodeURIComponent(order.id)}`);
        })
        .catch((error: unknown) => setActionError(errorMessage(error, "Couldn't start an order for this table.")))
        .finally(() => setBusy(false));
      return;
    }

    if (action.type === "open_order") {
      router.push(`/pos/orders?orderId=${encodeURIComponent(action.orderId)}`);
      return;
    }

    // transfer_required - never a silent open, per SPEC CAP-2 success criterion.
    setPendingTransfer({ tableId, orderId: action.orderId, tableLabel: table.label, ownerName: table.order?.ownerName ?? "another staff member" });
  }

  // CU-26: a QR guest session left open on a table with no order blocks the next guests - staff can end it.
  function handleResetTable(table: TableMapEntry) {
    setConfirmingReset(null);
    setBusy(true);
    setActionError(null);
    closeTableSession(table.id)
      .then(() => setTables((prev) => prev.map((t) => (t.id === table.id ? { ...t, guestSessionOpen: false } : t))))
      .catch((error: unknown) => setActionError(errorMessage(error, "Couldn't reset this table.")))
      .finally(() => setBusy(false));
  }

  const abandonedSessions = tables.filter((t) => t.guestSessionOpen && t.status === "empty");

  function handleTransferConfirm(reason: string) {
    if (!pendingTransfer) return;
    setBusy(true);
    transferOrder(pendingTransfer.orderId, currentStaffId, reason || undefined)
      .then((order) => {
        setTables((prev) => prev.map((t) => (t.id === pendingTransfer.tableId ? { ...t, order: { id: order.id, ownerStaffId: order.ownerId, ownerName: order.ownerName ?? null } } : t)));
        setPendingTransfer(null);
        router.push(`/pos/orders?orderId=${encodeURIComponent(pendingTransfer.orderId)}`);
      })
      .catch((error: unknown) => setActionError(errorMessage(error, "Couldn't transfer this table.")))
      .finally(() => setBusy(false));
  }

  return (
    <div data-testid="table-map" className="flex flex-1 flex-col">
      {/* Wraps on a phone (#206): the actions drop to their own row instead of squeezing the title and pushing Refresh off-screen. */}
      <PosHeader subtitle="Table Map" mode="tables">
        <p data-testid="current-staff" className="font-label w-full text-sm text-muted-foreground sm:w-auto">
          Signed in as <span className="font-semibold text-foreground">{currentStaffName}</span>
        </p>
        <Link
          href="/pos/open-orders"
          data-testid="table-map-open-orders-link"
          className="inline-flex max-md:min-h-10 items-center whitespace-nowrap rounded-md border border-border px-3 py-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground hover:bg-accent hover:text-accent-foreground"
        >
          Open orders
        </Link>
        {/* restiq-web#470: Payments (refunds, reprints) was only reachable from the shell pages. */}
        <Link
          href="/pos/payments"
          data-testid="table-map-payments-link"
          className="inline-flex max-md:min-h-10 items-center whitespace-nowrap rounded-md border border-border px-3 py-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground hover:bg-accent hover:text-accent-foreground"
        >
          Payments
        </Link>
        <button
          type="button"
          data-testid="table-map-refresh"
          onClick={onReload}
          className="max-md:min-h-10 whitespace-nowrap rounded-md border border-border px-3 py-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground hover:bg-accent hover:text-accent-foreground"
        >
          Refresh
        </button>
      </PosHeader>
      <SavedDataNotice savedAt={savedAt} />

      <div className="flex flex-1 flex-col gap-6 p-4 sm:p-6">
        <div data-testid="status-legend" className="flex flex-wrap gap-4">
          {LEGEND_STATUSES.map((status) => (
            <LegendItem key={status} status={status} />
          ))}
        </div>

        {actionError && (
          <div role="alert" data-testid="table-map-action-error" className="rounded-lg border border-status-alert/40 bg-card px-4 py-3 text-sm text-status-alert">
            {actionError}{" "}
            <button type="button" className="inline-flex min-h-10 min-w-10 items-center justify-center underline" onClick={() => setActionError(null)}>
              Dismiss
            </button>
          </div>
        )}

        {abandonedSessions.length > 0 && (
          <section data-testid="table-map-guest-sessions" className="flex flex-wrap items-center gap-3 rounded-lg border border-border bg-card px-4 py-3 text-sm">
            <span className="text-muted-foreground">QR guests joined but haven&apos;t ordered:</span>
            {/* restiq-web#551: ask in the page, like unlinking on the PIN pad, not with a browser pop-up. */}
            {confirmingReset ? (
              <div role="alert" data-testid="table-reset-confirm-panel" className="flex flex-wrap items-center gap-2">
                <p className="text-foreground">
                  Reset table {confirmingReset.label}? The guests&apos; QR session there ends and the next guests start a new one.
                </p>
                <Button
                  type="button"
                  variant="destructive"
                  className="min-h-11"
                  disabled={busy || savedAt !== null}
                  data-testid="table-reset-confirm"
                  onClick={() => handleResetTable(confirmingReset)}
                >
                  Reset table {confirmingReset.label}
                </Button>
                <Button type="button" variant="secondary" className="min-h-11" autoFocus data-testid="table-reset-cancel" onClick={() => setConfirmingReset(null)}>
                  Cancel
                </Button>
              </div>
            ) : (
              abandonedSessions.map((table) => (
                <button
                  key={table.id}
                  type="button"
                  data-testid={`table-reset-${table.id}`}
                  disabled={busy || savedAt !== null}
                  onClick={() => setConfirmingReset(table)}
                  className="min-h-11 rounded-md border border-border px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-accent disabled:opacity-50"
                >
                  Reset table {table.label}
                </button>
              ))
            )}
          </section>
        )}

        {groups.map((group) => (
          <section key={group.floorId} data-testid={`floor-group-${group.floorId}`} className="flex flex-col gap-3">
            <h2 className="font-label text-sm font-semibold uppercase tracking-wider text-muted-foreground">{group.floorName}</h2>
            {group.tables.length === 0 ? (
              <p className="text-sm text-muted-foreground">No tables on this floor.</p>
            ) : (
              <div className="flex flex-wrap gap-4">
                {group.tables.map((table) => (
                  <TableTile key={table.id} table={table} onTap={() => !busy && handleTap(table.id)} />
                ))}
              </div>
            )}
          </section>
        ))}

        {pendingTransfer && (
          <TransferOwnershipDialog
            open
            originLabel={`Table ${pendingTransfer.tableLabel}`}
            ownerName={pendingTransfer.ownerName}
            orderId={pendingTransfer.orderId}
            busy={busy}
            onCancel={() => setPendingTransfer(null)}
            onConfirm={handleTransferConfirm}
          />
        )}
      </div>
    </div>
  );
}

function LegendItem({ status }: Readonly<{ status: (typeof LEGEND_STATUSES)[number] }>) {
  const dotClass = status === "empty" ? "border-2 border-status-available" : "bg-status-occupied";
  return (
    <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
      <span className={`size-3 rounded-full ${dotClass}`} aria-hidden="true" />
      {TABLE_STATUS_LABEL[status]}
    </span>
  );
}

function LoadingShell() {
  return (
    <div data-testid="table-map-loading" className="flex flex-1 flex-col gap-6 p-6">
      <Skeleton className="h-8 w-48" />
      <div className="flex flex-wrap gap-4">
        {Array.from({ length: 6 }).map((_, i) => (
          <Skeleton key={i} className="h-24 w-24 rounded-lg" />
        ))}
      </div>
    </div>
  );
}

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof PosApiError ? error.message : fallback;
}
