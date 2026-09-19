// Pure Open & Held Orders logic (CAP-5, SPEC.md P6): the outlet-wide list of
// every non-closed Order, letting staff resume their own or take over
// someone else's via story 3's existing transferOrder action (reused, not
// reimplemented - stories.yaml story 6: "this screen is a list view over
// existing Order state, not a new ownership mechanism"). Kept free of React,
// same split as table-map-state.ts/shift-state.ts, so it's unit-testable
// without a DOM.
//
// RECONCILED (2026-08-27, restiq-web#60) against the real, merged
// restiq-backend `dev` contract (src/pos/orders/orders.controller.ts's
// `GET /pos/v1/outlets/:outletId/orders` and orders.dtos.ts's `OrderView`,
// read directly - restiq-backend#53 has since landed). Two things the
// original self-authored guess got wrong, both fixed here:
//  - the endpoint returns a bare `RawOpenOrder[]`, not a `{ outletId, orders }`
//    envelope - open-orders-screen.tsx was reading `data.orders`, always
//    `undefined` against the real payload (the reported crash).
//  - the real `OrderView` has no table label, staff name, item count, or
//    total - only `tableId`/`ownerId` (raw ids, no server-side join) and
//    `lines` (quantity/unitPriceMinor/modifiers, always present now that
//    CAP-3 order-lines has landed, so itemCount/totalMinor are always
//    derivable - the old "null until CAP-3 lands" case no longer applies).
//    `toOpenOrderEntry` below derives itemCount/totalMinor from `lines`
//    (reusing order-taking-state.ts's `computeUnitTotalMinor` - same
//    unitPrice+modifiers formula, not re-derived). There's no separate
//    `ownerStaffName` field - it'd just be a second copy of the same raw id
//    until a staff-name lookup exists server-side; callers show "You" for
//    the viewer's own orders (isOwnOrder) and the raw id otherwise.
//
// "Open and held" is SPEC/UX language for "every non-closed Order" - the
// real Order model only has open/sent/closed statuses, no distinct "held"
// status, so this never fabricates one: both open and sent orders show up
// here, closed ones never do - the real backend's listOpenOrders applies
// that same `status: { not: 'closed' }` filter server-side.
//
// RECONCILED (2026-09-02, restiq-backend#96) - this endpoint returns the
// same `OrderView` shape order-taking-state.ts's `RawOrder` does, which now
// carries a real `tableLabel` (the DiningTable's label, joined
// server-side) - `toOpenOrderEntry` reads it directly instead of the raw
// `tableId`, falling back to the id only if the field is somehow missing.
//
// WIDENED (restiq-web#271) for QR and kiosk orders alongside the original
// dine-in/counter split: `ownerId` is now nullable (a guest QR/kiosk order
// has no staff owner until someone takes it over) and `source`/`tokenNumber`/
// `ownerName`/line `guestName` are new, all optional so an older backend
// payload still parses. `originLabel` is gone - `originRef` replaces it with
// the per-origin reference (table vs token) the tabbed screen needs.

import { computeUnitTotalMinor } from "../../orders/[orderId]/order-taking-state";

export type OrderOrigin = "dine_in" | "counter" | "qr" | "kiosk";
export type OpenOrderStatus = "open" | "sent";
/** Kitchen progress for an order; "none" means nothing sent yet. */
export type KitchenState = "none" | "cooking" | "ready" | "served";

/** One line as the real backend returns it - only what this list view needs to derive itemCount/totalMinor/guestNames. */
export interface RawOpenOrderLine {
  quantity: number;
  unitPriceMinor: number;
  modifiers: { priceMinor: number }[];
  /** QR/kiosk orders can carry a per-line guest name (e.g. seat labels). */
  guestName?: string | null;
}

/** The real, verified wire shape of one entry in `GET /pos/v1/outlets/:outletId/orders`'s array response. */
export interface RawOpenOrder {
  id: string;
  /** null for a counter, QR, or kiosk order. */
  tableId: string | null;
  /** The DiningTable's real label for a dine-in/QR order; null otherwise. */
  tableLabel: string | null;
  /** null for a guest QR/kiosk order nobody has taken over yet. */
  ownerId: string | null;
  ownerName?: string | null;
  /** Origin hint from the backend; absent means dine-in/counter (see deriveOrigin). */
  source?: string;
  /** Counter/kiosk sequence number, shown instead of a table. */
  tokenNumber?: number | null;
  kitchenState?: KitchenState;
  status: OpenOrderStatus;
  /** ISO timestamp. */
  createdAt: string;
  lines: RawOpenOrderLine[];
}

export interface OpenOrderEntry {
  id: string;
  origin: OrderOrigin;
  /** Present for dine-in/QR orders; null otherwise. The real table label, see file header. */
  tableLabel: string | null;
  /** null for an unclaimed guest QR/kiosk order. */
  ownerStaffId: string | null;
  ownerName: string | null;
  tokenNumber: number | null;
  /** Distinct non-empty line guest names, in first-seen order. */
  guestNames: string[];
  kitchenState: KitchenState | null;
  status: OpenOrderStatus;
  /** ISO timestamp - mirrors table-map-state.ts's TableOrderSummary.openedAt naming. */
  openedAt: string;
  itemCount: number;
  totalMinor: number;
}

function lineTotalMinor(line: RawOpenOrderLine): number {
  return line.quantity * computeUnitTotalMinor(line.unitPriceMinor, line.modifiers);
}

function collectGuestNames(lines: readonly RawOpenOrderLine[]): string[] {
  const seen = new Set<string>();
  const names: string[] = [];
  for (const line of lines) {
    const name = line.guestName;
    if (!name || seen.has(name)) continue;
    seen.add(name);
    names.push(name);
  }
  return names;
}

/** Unknown future `source` strings fall back to the table-vs-token split, same as when `source` is absent. */
export function deriveOrigin(raw: RawOpenOrder): OrderOrigin {
  if (raw.source === "kiosk") return "kiosk";
  if (raw.source === "qr") return "qr";
  return raw.tableId !== null ? "dine_in" : "counter";
}

export function toOpenOrderEntry(raw: RawOpenOrder): OpenOrderEntry {
  return {
    id: raw.id,
    origin: deriveOrigin(raw),
    tableLabel: raw.tableLabel ?? raw.tableId,
    ownerStaffId: raw.ownerId,
    ownerName: raw.ownerName ?? null,
    tokenNumber: raw.tokenNumber ?? null,
    guestNames: collectGuestNames(raw.lines),
    kitchenState: raw.kitchenState ?? null,
    status: raw.status,
    openedAt: raw.createdAt,
    itemCount: raw.lines.reduce((sum, line) => sum + line.quantity, 0),
    totalMinor: raw.lines.reduce((sum, line) => sum + lineTotalMinor(line), 0),
  };
}

export const OPEN_ORDER_STATUS_LABEL: Record<OpenOrderStatus, string> = {
  open: "Open",
  sent: "Sent to kitchen",
};

export const ORIGIN_LABEL: Record<OrderOrigin, string> = {
  dine_in: "Dine-in",
  counter: "Counter",
  qr: "QR",
  kiosk: "Kiosk",
};

export const KITCHEN_LABEL: Record<KitchenState, string> = {
  none: "-",
  cooking: "Cooking",
  ready: "Ready",
  served: "Served",
};

export function isOwnOrder(order: OpenOrderEntry, currentStaffId: string): boolean {
  return order.ownerStaffId !== null && order.ownerStaffId === currentStaffId;
}

/** The per-origin reference shown in the "Order" column and the transfer dialog: table for dine-in/QR, token for counter/kiosk. */
export function originRef(order: OpenOrderEntry): string {
  if (order.origin === "dine_in" || order.origin === "qr") return `Table ${order.tableLabel ?? "?"}`;
  if (order.origin === "counter") return order.tokenNumber !== null ? `Token ${order.tokenNumber}` : "Counter";
  return order.tokenNumber !== null ? `Kiosk ${order.tokenNumber}` : "Kiosk";
}

/** Never a raw id - "You" for the viewer's own order, "Unclaimed" for no owner, else the real name (or "Staff" if the name is somehow missing). */
export function serverLabel(order: OpenOrderEntry, currentStaffId: string): string {
  if (isOwnOrder(order, currentStaffId)) return "You";
  if (order.ownerStaffId === null) return "Unclaimed";
  return order.ownerName || "Staff";
}

export function elapsedLabel(openedAt: string, now: Date = new Date()): string {
  const minutes = Math.max(0, Math.floor((now.getTime() - new Date(openedAt).getTime()) / 60000));
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) {
    const rest = minutes % 60;
    return rest === 0 ? `${hours}h` : `${hours}h ${rest}m`;
  }
  const days = Math.floor(hours / 24);
  const restHours = hours % 24;
  return restHours === 0 ? `${days}d` : `${days}d ${restHours}h`;
}

/** Documented assumption, no tenant setting: an order this old with nothing rung on it is treated as abandoned, not just slow. */
export const ABANDONED_AFTER_MINUTES = 24 * 60;

export function isAbandoned(order: OpenOrderEntry, now: Date = new Date()): boolean {
  if (order.status !== "open" || order.itemCount !== 0) return false;
  const minutes = Math.floor((now.getTime() - new Date(order.openedAt).getTime()) / 60000);
  return minutes >= ABANDONED_AFTER_MINUTES;
}

export interface OpenOrdersSummary {
  count: number;
  totalMinor: number;
}

export function summarize(orders: readonly OpenOrderEntry[]): OpenOrdersSummary {
  return { count: orders.length, totalMinor: orders.reduce((sum, order) => sum + order.totalMinor, 0) };
}

export type TabKey = "all" | "dine_in" | "counter" | "qr" | "kiosk";

export const ORDER_TABS: { key: TabKey; label: string }[] = [
  { key: "all", label: "All" },
  { key: "dine_in", label: "Dine-in" },
  { key: "counter", label: "Counter" },
  { key: "qr", label: "QR" },
  { key: "kiosk", label: "Kiosk" },
];

export function filterByTab(orders: readonly OpenOrderEntry[], key: TabKey): OpenOrderEntry[] {
  return key === "all" ? [...orders] : orders.filter((order) => order.origin === key);
}

export function tabCounts(orders: readonly OpenOrderEntry[]): Record<TabKey, number> {
  const counts: Record<TabKey, number> = { all: orders.length, dine_in: 0, counter: 0, qr: 0, kiosk: 0 };
  for (const order of orders) counts[order.origin] += 1;
  return counts;
}
