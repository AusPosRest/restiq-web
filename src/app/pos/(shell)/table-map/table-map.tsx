"use client";

// P2 Table Map View (CAP-2), upgraded to the live floor (issue #268):
// EXPERIENCE.md IA "tap an empty table to start an order, tap an occupied
// one to open it" now runs over buildFloorTiles' richer per-order state
// (kitchen progress, elapsed time, unclaimed QR orders) instead of the bare
// empty/occupied status, polled every 15s via useLiveLoad rather than a
// single fetch. The header's "Open orders"/"Switch to Counter Mode" links
// and the "Signed in as" line moved into the shell's persistent nav
// (src/app/pos/(shell)/layout.tsx) - this screen keeps only its own title
// and Refresh.
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { markOrderServed, releaseOrder, startOrder, transferOrder, PosApiError } from "../../api";
import { LoadErrorPanel, Skeleton } from "../../data-states";
import { useLiveLoad } from "../../use-live-pos-load";
import { formatMinor } from "../shift/shift-state";
import {
  buildAttention,
  buildFloorTiles,
  filterTiles,
  needsAction,
  type FloorFilter,
  type FloorTile,
  type RawFloorOrder,
} from "./live-floor-state";
import {
  deriveTapAction,
  toTableMapEntry,
  type RawTableMapEntry,
  type TableMapEntry,
  type TableStatus,
} from "./table-map-state";
import { NeedsActionStrip } from "./needs-action-strip";
import { TableQuickPanel } from "./table-quick-panel";
import { TableTile } from "./table-shape";
import { TransferOwnershipDialog } from "./transfer-ownership-dialog";

const POLL_MS = 15000;
const NOW_REFRESH_MS = 30000;

const FILTERS: { key: FloorFilter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "mine", label: "Mine" },
  { key: "needs_action", label: "Needs action" },
];

export function TableMap({
  outletId,
  currentStaffId,
}: Readonly<{ outletId: string; currentStaffId: string; currentStaffName: string }>) {
  const tableMapLoad = useLiveLoad<RawTableMapEntry[]>(`outlets/${outletId}/table-map`, POLL_MS);
  const ordersLoad = useLiveLoad<RawFloorOrder[]>(`outlets/${outletId}/orders`, POLL_MS);

  if (tableMapLoad.loading) return <LoadingShell />;
  if (tableMapLoad.failed || !tableMapLoad.data) {
    return <LoadErrorPanel testId="table-map-error" message="Couldn't load the table map." onRetry={tableMapLoad.reload} />;
  }

  return (
    <TableMapLoaded
      entries={tableMapLoad.data}
      orders={ordersLoad.data}
      ordersFailed={ordersLoad.failed}
      stale={tableMapLoad.stale || ordersLoad.stale}
      outletId={outletId}
      currentStaffId={currentStaffId}
      onReload={() => {
        tableMapLoad.reload();
        ordersLoad.reload();
      }}
    />
  );
}

function TableMapLoaded({
  entries,
  orders,
  ordersFailed,
  stale,
  outletId,
  currentStaffId,
  onReload,
}: Readonly<{
  entries: RawTableMapEntry[];
  orders: RawFloorOrder[] | null;
  ordersFailed: boolean;
  stale: boolean;
  outletId: string;
  currentStaffId: string;
  onReload: () => void;
}>) {
  const router = useRouter();
  // `tables` needs to be local, mutable state (tap actions patch it
  // optimistically below) that still re-syncs whenever a fresh poll lands -
  // adjusted during render (React's documented pattern for state that
  // resets on a prop change) rather than in an effect, to avoid the extra
  // render an effect-driven setState would cost.
  const [prevEntries, setPrevEntries] = useState(entries);
  const [tables, setTables] = useState<TableMapEntry[]>(() => entries.map(toTableMapEntry));
  if (entries !== prevEntries) {
    setPrevEntries(entries);
    setTables(entries.map(toTableMapEntry));
  }

  // `now` drives elapsed-time/aged display - Date.now() is impure, so it's
  // only ever read inside a deferred callback (never during render, per
  // React's purity rule): a zero-delay timeout refreshes it as soon as
  // fresh data lands (the effect re-runs on `entries`/`orders`), on top of
  // its own 30s tick so a tile ages even between polls.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const immediate = setTimeout(() => setNow(Date.now()), 0);
    const interval = setInterval(() => setNow(Date.now()), NOW_REFRESH_MS);
    return () => {
      clearTimeout(immediate);
      clearInterval(interval);
    };
  }, [entries, orders]);

  const [filter, setFilter] = useState<FloorFilter>("all");
  const [selectedFloor, setSelectedFloor] = useState<string | null>(null);
  const [query, setQuery] = useState("");

  const [pendingTransfer, setPendingTransfer] = useState<{ tableId: string; orderId: string; tableLabel: string; ownerId: string } | null>(null);
  const [selectedTableId, setSelectedTableId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const floorTiles = useMemo(() => buildFloorTiles(tables, orders ?? [], currentStaffId, now), [tables, orders, currentStaffId, now]);

  const floors = useMemo(() => {
    const seen = new Map<string, string>();
    for (const tile of floorTiles) if (!seen.has(tile.table.floorId)) seen.set(tile.table.floorId, tile.table.floorName);
    return [...seen.entries()].map(([floorId, floorName]) => ({ floorId, floorName }));
  }, [floorTiles]);

  const filteredTiles = useMemo(
    () => filterTiles(floorTiles, { filter, floorId: selectedFloor, query }),
    [floorTiles, filter, selectedFloor, query],
  );
  const selectedTile = selectedTableId === null ? null : (floorTiles.find((t) => t.table.id === selectedTableId) ?? null);
  const servedOrderId = selectedTile?.orderId ?? null;
  const releasableOrderId = selectedTile?.isMine && selectedTile.state === "open" && selectedTile.itemCount === 0 ? servedOrderId : null;
  const groups = groupTilesByFloor(filteredTiles);
  const attention = useMemo(() => buildAttention(floorTiles), [floorTiles]);

  const mineCount = floorTiles.filter((t) => t.isMine).length;
  const needsActionCount = floorTiles.filter(needsAction).length;
  const openTiles = floorTiles.filter((t) => t.state !== "available");
  const openTotalMinor = openTiles.reduce((sum, t) => sum + (t.totalMinor ?? 0), 0);
  const filterCount: Record<FloorFilter, number> = { all: floorTiles.length, mine: mineCount, needs_action: needsActionCount };

  function applyOwnerUpdate(tableId: string, order: { id: string; ownerId: string }, status?: TableStatus) {
    setTables((prev) =>
      prev.map((t) => (t.id === tableId ? { ...t, ...(status ? { status } : {}), order: { id: order.id, ownerStaffId: order.ownerId } } : t)),
    );
  }

  // An empty table goes straight to a new order (the hot path); an occupied one opens the quick panel first.
  function handleTap(tableId: string) {
    const tile = floorTiles.find((t) => t.table.id === tableId);
    if (!tile) return;
    if (tile.state === "available") runTapAction(tableId);
    else setSelectedTableId(tableId);
  }

  function handleMarkServed(orderId: string) {
    setBusy(true);
    setActionError(null);
    markOrderServed(orderId)
      .then(onReload)
      .catch((error: unknown) => setActionError(errorMessage(error, "Couldn't mark this table served.")))
      .finally(() => setBusy(false));
  }

  function handleRelease(orderId: string) {
    setBusy(true);
    setActionError(null);
    releaseOrder(orderId)
      .then(() => {
        setSelectedTableId(null);
        onReload();
      })
      .catch((error: unknown) => setActionError(errorMessage(error, "Couldn't release this table.")))
      .finally(() => setBusy(false));
  }

  function runTapAction(tableId: string) {
    if (busy) return;
    const tile = floorTiles.find((t) => t.table.id === tableId);
    if (!tile) return;
    setActionError(null);

    // Guest QR order nobody owns yet: taking it over IS the tap action, no
    // confirmation dialog - there's no existing owner to transfer away from.
    if (tile.state === "unclaimed" && tile.orderId) {
      setBusy(true);
      transferOrder(tile.orderId, currentStaffId)
        .then((order) => {
          applyOwnerUpdate(tableId, order);
          router.push(`/pos/orders/${order.id}`);
        })
        .catch((error: unknown) => setActionError(errorMessage(error, "Couldn't take over this order.")))
        .finally(() => setBusy(false));
      return;
    }

    const action = deriveTapAction(tile.table, currentStaffId);

    if (action.type === "start_order") {
      setBusy(true);
      startOrder(outletId, tableId)
        .then((order) => {
          applyOwnerUpdate(tableId, order, "occupied");
          router.push(`/pos/orders/${order.id}`);
        })
        .catch((error: unknown) => setActionError(errorMessage(error, "Couldn't start an order for this table.")))
        .finally(() => setBusy(false));
      return;
    }

    if (action.type === "open_order") {
      router.push(`/pos/orders/${action.orderId}`);
      return;
    }

    // transfer_required - never a silent open, per SPEC CAP-2 success criterion.
    setPendingTransfer({ tableId, orderId: action.orderId, tableLabel: tile.table.label, ownerId: action.ownerId });
  }

  function handleTransferConfirm(reason: string) {
    if (!pendingTransfer) return;
    setBusy(true);
    transferOrder(pendingTransfer.orderId, currentStaffId, reason || undefined)
      .then((order) => {
        applyOwnerUpdate(pendingTransfer.tableId, order);
        setPendingTransfer(null);
        router.push(`/pos/orders/${pendingTransfer.orderId}`);
      })
      .catch((error: unknown) => setActionError(errorMessage(error, "Couldn't transfer this table.")))
      .finally(() => setBusy(false));
  }

  return (
    <div className="flex flex-1">
      <div data-testid="table-map" className="flex min-w-0 flex-1 flex-col gap-6 p-4 sm:p-6">
        <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
          <div className="shrink-0">
            <p className="font-headline whitespace-nowrap text-xl font-bold text-primary">Floor</p>
          </div>
          <button
            type="button"
            data-testid="table-map-refresh"
            onClick={onReload}
            className="whitespace-nowrap rounded-md border border-border px-3 py-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground hover:bg-accent hover:text-accent-foreground"
          >
            Refresh
          </button>
        </header>

        {actionError && (
          <div role="alert" data-testid="table-map-action-error" className="rounded-lg border border-status-alert/40 bg-card px-4 py-3 text-sm text-status-alert">
            {actionError}{" "}
            <button type="button" className="underline" onClick={() => setActionError(null)}>
              Dismiss
            </button>
          </div>
        )}

        <div data-testid="floor-summary" className="flex flex-wrap gap-2 text-xs">
          <SummaryPill testId="floor-summary-open">{openTiles.length} open</SummaryPill>
          <SummaryPill testId="floor-summary-mine">Mine {mineCount}</SummaryPill>
          <SummaryPill testId="floor-summary-total">Open total {formatMinor(openTotalMinor)}</SummaryPill>
          {stale && <SummaryPill testId="floor-summary-stale">Reconnecting...</SummaryPill>}
        </div>

        {ordersFailed && (
          <p data-testid="floor-orders-hint" className="text-xs text-muted-foreground">
            Live details unavailable
          </p>
        )}

        <NeedsActionStrip items={attention} onSelect={(item) => handleTap(item.tableId)} />

        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap gap-2">
            {FILTERS.map(({ key, label }) => (
              <Button
                key={key}
                type="button"
                size="sm"
                variant={filter === key ? "default" : "outline"}
                data-testid={`floor-filter-${key}`}
                onClick={() => setFilter(key)}
              >
                {label} ({filterCount[key]})
              </Button>
            ))}
          </div>

          {floors.length > 1 && (
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant={selectedFloor === null ? "default" : "outline"} data-testid="floor-chip-all" onClick={() => setSelectedFloor(null)}>
                All floors
              </Button>
              {floors.map((f) => (
                <Button
                  key={f.floorId}
                  size="sm"
                  variant={selectedFloor === f.floorId ? "default" : "outline"}
                  data-testid={`floor-chip-${f.floorId}`}
                  onClick={() => setSelectedFloor(f.floorId)}
                >
                  {f.floorName}
                </Button>
              ))}
            </div>
          )}

          <input
            type="search"
            data-testid="floor-search"
            aria-label="Search tables"
            placeholder="Search tables"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            className="w-full max-w-xs rounded-lg border border-border bg-input px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </div>

        {filteredTiles.length === 0 ? (
          <p data-testid="floor-empty" className="text-sm text-muted-foreground">
            No tables match
          </p>
        ) : (
          groups.map((group) => (
            <section key={group.floorId} data-testid={`floor-group-${group.floorId}`} className="flex flex-col gap-3">
              <h2 className="font-label text-sm font-semibold uppercase tracking-wider text-muted-foreground">{group.floorName}</h2>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5">
                {group.tiles.map((tile) => (
                  <TableTile key={tile.table.id} tile={tile} onTap={() => handleTap(tile.table.id)} />
                ))}
              </div>
            </section>
          ))
        )}

        {pendingTransfer && (
          <TransferOwnershipDialog
            open
            originLabel={`Table ${pendingTransfer.tableLabel}`}
            ownerName={pendingTransfer.ownerId}
            busy={busy}
            onCancel={() => setPendingTransfer(null)}
            onConfirm={handleTransferConfirm}
          />
        )}
      </div>
      {selectedTile && (
        <div className="md:sticky md:top-0 md:self-start">
          <TableQuickPanel
            tile={selectedTile}
            busy={busy}
            onClose={() => setSelectedTableId(null)}
            onStart={() => runTapAction(selectedTile.table.id)}
            onOpen={() => runTapAction(selectedTile.table.id)}
            onTakeOver={() => runTapAction(selectedTile.table.id)}
            onMarkServed={servedOrderId ? () => handleMarkServed(servedOrderId) : undefined}
            onRelease={releasableOrderId ? () => handleRelease(releasableOrderId) : undefined}
          />
        </div>
      )}
    </div>
  );
}

/** Same grouping idea as table-map-state.ts's groupTablesByFloor, over FloorTile[] instead of TableMapEntry[] - kept local since the two shapes differ. */
function groupTilesByFloor(tiles: readonly FloorTile[]): { floorId: string; floorName: string; tiles: FloorTile[] }[] {
  const order: string[] = [];
  const names = new Map<string, string>();
  const byFloor = new Map<string, FloorTile[]>();
  for (const tile of tiles) {
    const { floorId, floorName } = tile.table;
    let bucket = byFloor.get(floorId);
    if (!bucket) {
      bucket = [];
      byFloor.set(floorId, bucket);
      names.set(floorId, floorName);
      order.push(floorId);
    }
    bucket.push(tile);
  }
  return order.map((floorId) => ({ floorId, floorName: names.get(floorId) || floorId, tiles: byFloor.get(floorId) ?? [] }));
}

function SummaryPill({ testId, children }: Readonly<{ testId: string; children: React.ReactNode }>) {
  return (
    <span data-testid={testId} className="rounded-full border border-border px-2.5 py-1 font-semibold text-muted-foreground">
      {children}
    </span>
  );
}

function LoadingShell() {
  return (
    <div data-testid="table-map-loading" className="flex flex-1 flex-col gap-6 p-6">
      <Skeleton className="h-8 w-48" />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5">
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
