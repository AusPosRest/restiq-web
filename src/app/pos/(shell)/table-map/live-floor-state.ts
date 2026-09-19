// Pure live-floor logic (issue #268): joins the table-map read with the outlet's open orders
// into one rich tile per table, then filters it and derives the "needs action" strip.
// STUB CONTRACT - the exports and types below are the agreed interface between the workers
// building the logic, the floor UI and the quick panel; do not change a signature without
// telling the lead. Bodies are filled in by the logic worker.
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
  throw new Error("stub: formatElapsed");
}

/** One tile per table, in the same order as `tables`. `now` is epoch ms (injected for tests). */
export function buildFloorTiles(
  tables: readonly TableMapEntry[],
  orders: readonly RawFloorOrder[],
  currentStaffId: string,
  now: number,
): FloorTile[] {
  throw new Error("stub: buildFloorTiles");
}

/** True for ready, unclaimed and aged tiles. */
export function needsAction(tile: FloorTile): boolean {
  throw new Error("stub: needsAction");
}

export function filterTiles(tiles: readonly FloorTile[], input: FloorFilterInput): FloorTile[] {
  throw new Error("stub: filterTiles");
}

/** Ordered most urgent first: ready, then unclaimed, then aged (longest first). */
export function buildAttention(tiles: readonly FloorTile[]): AttentionItem[] {
  throw new Error("stub: buildAttention");
}
