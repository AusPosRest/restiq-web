// Pure live-floor logic (issue #268): joins the table-map read with the outlet's open orders
// into one rich tile per table, then filters it and derives the "needs action" strip.
// STUB CONTRACT - the exports and types below are the agreed interface between the workers
// building the logic, the floor UI and the quick panel; do not change a signature without
// telling the lead. Bodies are filled in by the logic worker.
import { computeUnitTotalMinor } from "../../orders/[orderId]/order-taking-state";
import type { RawOpenOrderLine } from "../open-orders/open-orders-state";
import type { TableMapEntry } from "./table-map-state";

/** Kitchen progress for an order. Absent until restiq-backend#162 lands - treat absent as "unknown". */
export type KitchenState = "none" | "cooking" | "ready" | "served";

/** Wire shape of one entry of `GET /pos/v1/outlets/:outletId/orders` as the floor needs it. */
export interface RawFloorOrder {
  id: string;
  tableId: string | null;
  tableLabel: string | null;
  /** null = a guest QR order nobody has taken over yet. */
  ownerId: string | null;
  status: "open" | "sent";
  source?: "pos" | "qr";
  /** ISO timestamp. */
  createdAt: string;
  lines: RawOpenOrderLine[];
  kitchenState?: KitchenState;
  servedAt?: string | null;
}

/**
 * available  - no order
 * open       - order being taken, not yet sent
 * in_kitchen - sent / kitchen is cooking
 * ready      - kitchen finished, food waiting to be served
 * served     - food served, guests eating
 * unclaimed  - guest QR order with no staff owner yet (needs take-over)
 */
export type FloorTileState = "available" | "open" | "in_kitchen" | "ready" | "served" | "unclaimed";

export interface FloorTile {
  table: TableMapEntry;
  state: FloorTileState;
  orderId: string | null;
  ownerId: string | null;
  isMine: boolean;
  /** ISO createdAt of the order, null when there is no order. */
  openedAt: string | null;
  elapsedMinutes: number | null;
  /** elapsedMinutes >= AGED_AFTER_MINUTES. */
  aged: boolean;
  itemCount: number;
  totalMinor: number | null;
}

/** Documented assumption (no tenant setting yet): a table open this long is flagged red. */
export const AGED_AFTER_MINUTES = 60;

export const FLOOR_TILE_STATE_LABEL: Record<FloorTileState, string> = {
  available: "Available",
  open: "Taking order",
  in_kitchen: "In kitchen",
  ready: "Ready to serve",
  served: "Served",
  unclaimed: "QR order",
};

export type FloorFilter = "all" | "mine" | "needs_action";

export interface FloorFilterInput {
  filter: FloorFilter;
  /** null = every floor. */
  floorId: string | null;
  /** Free text matched case-insensitively against the table label and the order id prefix. */
  query: string;
}

export interface AttentionItem {
  kind: "ready" | "unclaimed" | "aged";
  tableId: string;
  orderId: string;
  /** e.g. "T-4 food ready" */
  text: string;
  /** e.g. "Serve", "Take over", "Check" */
  actionLabel: string;
}

/** Minutes -> "12 min" / "1 h 14". */
export function formatElapsed(minutes: number): string {
  const whole = Math.floor(minutes);
  if (whole < 60) return `${whole} min`;
  const hours = Math.floor(whole / 60);
  const rest = whole % 60;
  return `${hours} h ${String(rest).padStart(2, "0")}`;
}

function deriveOrderState(order: RawFloorOrder): FloorTileState {
  if (order.ownerId === null) return "unclaimed";
  if (order.kitchenState === "ready") return "ready";
  if (order.kitchenState === "cooking") return "in_kitchen";
  if (order.kitchenState === "served") return "served";
  if (order.status === "sent") return "in_kitchen";
  return "open";
}

function oldestMatch(orders: readonly RawFloorOrder[], tableId: string): RawFloorOrder | null {
  let oldest: RawFloorOrder | null = null;
  for (const order of orders) {
    if (order.tableId !== tableId) continue;
    if (oldest === null || Date.parse(order.createdAt) < Date.parse(oldest.createdAt)) oldest = order;
  }
  return oldest;
}

/** One tile per table, in the same order as `tables`. `now` is epoch ms (injected for tests). */
export function buildFloorTiles(
  tables: readonly TableMapEntry[],
  orders: readonly RawFloorOrder[],
  currentStaffId: string,
  now: number,
): FloorTile[] {
  return tables.map((table) => {
    const order = oldestMatch(orders, table.id);
    if (order !== null) {
      const elapsedMinutes = Math.max(0, Math.floor((now - Date.parse(order.createdAt)) / 60000));
      return {
        table,
        state: deriveOrderState(order),
        orderId: order.id,
        ownerId: order.ownerId,
        isMine: order.ownerId === currentStaffId,
        openedAt: order.createdAt,
        elapsedMinutes,
        aged: elapsedMinutes >= AGED_AFTER_MINUTES,
        itemCount: order.lines.reduce((sum, line) => sum + line.quantity, 0),
        totalMinor: order.lines.reduce((sum, line) => sum + line.quantity * computeUnitTotalMinor(line.unitPriceMinor, line.modifiers), 0),
      };
    }
    // Table map says occupied but the open-orders read has no matching order - occupied-without-detail, not "in kitchen".
    if (table.order !== null) {
      return {
        table,
        state: "open" as const,
        orderId: table.order.id,
        ownerId: table.order.ownerStaffId,
        isMine: table.order.ownerStaffId === currentStaffId,
        openedAt: null,
        elapsedMinutes: null,
        aged: false,
        itemCount: 0,
        totalMinor: null,
      };
    }
    return {
      table,
      state: "available" as const,
      orderId: null,
      ownerId: null,
      isMine: false,
      openedAt: null,
      elapsedMinutes: null,
      aged: false,
      itemCount: 0,
      totalMinor: null,
    };
  });
}

/** True for ready, unclaimed and aged tiles. */
export function needsAction(tile: FloorTile): boolean {
  return tile.state === "ready" || tile.state === "unclaimed" || tile.aged;
}

export function filterTiles(tiles: readonly FloorTile[], input: FloorFilterInput): FloorTile[] {
  const query = input.query.trim().toLowerCase();
  return tiles.filter((tile) => {
    if (input.floorId !== null && tile.table.floorId !== input.floorId) return false;
    if (input.filter === "mine" && !tile.isMine) return false;
    if (input.filter === "needs_action" && !needsAction(tile)) return false;
    if (query !== "" && !tile.table.label.toLowerCase().includes(query)) return false;
    return true;
  });
}

/** Ordered most urgent first: ready, then unclaimed, then aged (longest first). */
export function buildAttention(tiles: readonly FloorTile[]): AttentionItem[] {
  const ready: AttentionItem[] = [];
  const unclaimed: AttentionItem[] = [];
  const aged: { item: AttentionItem; elapsedMinutes: number }[] = [];
  for (const tile of tiles) {
    if (tile.orderId === null) continue;
    const orderId = tile.orderId;
    if (tile.state === "ready") {
      ready.push({ kind: "ready", tableId: tile.table.id, orderId, text: `${tile.table.label} food ready`, actionLabel: "Serve" });
    } else if (tile.state === "unclaimed") {
      unclaimed.push({ kind: "unclaimed", tableId: tile.table.id, orderId, text: `${tile.table.label} QR order`, actionLabel: "Take over" });
    } else if (tile.aged) {
      const elapsedMinutes = tile.elapsedMinutes ?? 0;
      aged.push({
        item: { kind: "aged", tableId: tile.table.id, orderId, text: `${tile.table.label} open ${formatElapsed(elapsedMinutes)}`, actionLabel: "Check" },
        elapsedMinutes,
      });
    }
  }
  aged.sort((a, b) => b.elapsedMinutes - a.elapsedMinutes);
  return [...ready, ...unclaimed, ...aged.map((entry) => entry.item)];
}
