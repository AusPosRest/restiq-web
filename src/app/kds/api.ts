// Typed client-side access to the backend's real, merged /kitchen/v1 API
// (restiq-backend#70, kitchen-display CAP-1, issue #67) via the /kds/api
// pass-through. Mirrors src/app/pos/api.ts's shape (PosApiError -> KdsApiError,
// posApi -> kdsApi). Shapes below are copied verbatim from
// restiq-backend's src/kitchen/tickets.dtos.ts - read directly, not guessed
// (this story's brief: "read story 1's real committed ticket API before
// wiring"). No request bodies on bump/recall/refire and no actor
// attribution anywhere in this API - an approved decision (SPEC open
// question resolved "no" - shared station screen, FR-34), not an omission.
import { posApi } from "../pos/api";

export class KdsApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: string,
  ) {
    super(message);
  }
}

export async function kdsApi<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/kds/api/${path}`, {
      ...init,
      headers: { "content-type": "application/json", ...init?.headers },
    });
  } catch {
    throw new KdsApiError("The API could not be reached", 0);
  }
  const body: unknown = res.status === 204 ? null : await res.json().catch(() => null);
  if (!res.ok) {
    const error = (body as { error?: { code?: string; message?: string } } | null)?.error;
    throw new KdsApiError(error?.message ?? "The request failed", res.status, error?.code);
  }
  return body as T;
}

export interface StationView {
  id: string;
  name: string;
  ageingThresholdMinutes: number;
}

export interface TicketLineModifierView {
  id: string;
  name: string;
}

export interface TicketLineView {
  id: string;
  orderLineId: string;
  itemId: string;
  itemName: string;
  variantName: string | null;
  /** restiq-backend#160: the combo this item was picked in, so expo sends the combo out together. */
  comboName?: string | null;
  quantity: number;
  seatNumber: number | null;
  modifiers: TicketLineModifierView[];
  addOnBatch: number;
  voided: boolean;
}

export interface TicketView {
  id: string;
  orderId: string;
  stationId: string | null;
  stationName: string | null;
  tableLabel: string | null;
  tokenNumber: number | null;
  /** "preparing" = a cook tapped START (restiq-backend#166). "bumped" is the internal name for READY. */
  status: "queued" | "preparing" | "bumped";
  firedAt: string;
  /** When START was tapped. Optional so an older backend (no preparing step) still works. */
  startedAt?: string | null;
  bumpedAt: string | null;
  recallCount: number;
  recalled: boolean;
  lines: TicketLineView[];
}

/** One station's slice of an expo order - `ready` is true only once every ticket at this station for this order has been bumped. */
export interface ExpoStationEntryView {
  stationId: string | null;
  stationName: string | null;
  ready: boolean;
  tickets: TicketView[];
}

/** One consolidated order for K2 Expo (CAP-3) - `waitingOn` is exactly the not-yet-bumped, non-voided lines across every station for this order (backend-computed, not re-derived client-side). */
export interface ExpoOrderView {
  orderId: string;
  tableLabel: string | null;
  tokenNumber: number | null;
  stations: ExpoStationEntryView[];
  waitingOn: TicketLineView[];
  /** restiq-backend#165: 'cooking' | 'ready' | 'served' (same derivation as the POS floor). Optional so an older backend still works - expo-state.ts's `expoPhase` falls back to the stations' readiness. */
  kitchenState?: "none" | "cooking" | "ready" | "served";
  servedAt?: string | null;
}

/** GET /kitchen/v1/outlets/:outletId/stations - the station-picker list. */
export function listStations(outletId: string): Promise<StationView[]> {
  return kdsApi<StationView[]>(`outlets/${encodeURIComponent(outletId)}/stations`);
}

/** GET /kitchen/v1/outlets/:outletId/expo - every still-in-flight ("sent") order, consolidated across stations (CAP-3). */
export function expoBoard(outletId: string): Promise<ExpoOrderView[]> {
  return kdsApi<ExpoOrderView[]>(`outlets/${encodeURIComponent(outletId)}/expo`);
}

/**
 * GET /kitchen/v1/outlets/:outletId/stations/:stationId/queue - queued
 * tickets oldest-first. `stationId` accepts a real station id or the
 * literal string "unrouted" (the synthetic no-station grouping, only
 * reachable when the outlet has zero stations).
 */
export function stationQueue(outletId: string, stationId: string): Promise<TicketView[]> {
  return kdsApi<TicketView[]>(`outlets/${encodeURIComponent(outletId)}/stations/${encodeURIComponent(stationId)}/queue`);
}

/** One item's live production count across all open (queued) tickets - server-aggregated from real ticket lines, never fabricated (SPEC CAP-5). */
export interface AllDaySummaryEntryView {
  itemId: string;
  itemName: string;
  quantity: number;
}

/** GET /kitchen/v1/outlets/:outletId/all-day-summary - server-computed per-item counts from queued ticket lines, alphabetical by item name (K4 sorts client-side). */
export function allDaySummary(outletId: string): Promise<AllDaySummaryEntryView[]> {
  return kdsApi<AllDaySummaryEntryView[]>(`outlets/${encodeURIComponent(outletId)}/all-day-summary`);
}

/**
 * A bumped ticket plus its full recall history (CAP-4: "the bumped view
 * retains it with its recall history") - ISO timestamps of every recall
 * this ticket has been through, read from the backend's append-only
 * TicketEvent log (restiq-backend `tickets.service.ts`'s `bumped()`), not
 * derived from `recallCount` alone.
 */
export interface BumpedTicketView extends TicketView {
  recallHistory: string[];
}

/**
 * GET /kitchen/v1/outlets/:outletId/bumped - bumped tickets, most-recently-
 * bumped first (the backend's own `orderBy: { bumpedAt: 'desc' }` - see its
 * `bumped()` doc comment). K3 resolves CAP-4's undocumented ordering this
 * way rather than inventing an independent client sort.
 */
export function bumpedTickets(outletId: string): Promise<BumpedTicketView[]> {
  return kdsApi<BumpedTicketView[]>(`outlets/${encodeURIComponent(outletId)}/bumped`);
}

/** START: the cook began preparing this ticket (queued -> preparing). */
export function startTicket(ticketId: string): Promise<TicketView> {
  return kdsApi<TicketView>(`tickets/${encodeURIComponent(ticketId)}/start`, { method: "POST" });
}

/** READY (the backend calls it bump): the ticket is done, its station is ready for Expo. */
export function bumpTicket(ticketId: string): Promise<TicketView> {
  return kdsApi<TicketView>(`tickets/${encodeURIComponent(ticketId)}/bump`, { method: "POST" });
}

export function recallTicket(ticketId: string): Promise<TicketView> {
  return kdsApi<TicketView>(`tickets/${encodeURIComponent(ticketId)}/recall`, { method: "POST" });
}

export function refireTicket(ticketId: string): Promise<TicketView> {
  return kdsApi<TicketView>(`tickets/${encodeURIComponent(ticketId)}/refire`, { method: "POST" });
}

/**
 * Marks an order served - the same POS action the floor's "Mark served" uses
 * (restiq-backend#162, `POST /pos/v1/orders/:id/served`), reached through the
 * shared pos session. The table flips to Served on the POS floor and the
 * order drops off Expo.
 */
export function serveOrder(orderId: string): Promise<unknown> {
  return posApi<unknown>(`orders/${encodeURIComponent(orderId)}/served`, { method: "POST" });
}
