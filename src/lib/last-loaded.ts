// restiq-web#610: what the app build shows while the server cannot be reached - the last good answer
// to each read listed below, kept in localStorage (docs/DECISIONS.md ADR-019). Written and read only
// by till-api.ts and usePosLoad. Nothing is stored in the hosted build.
//
// An answer belongs to the restaurant, outlet and staff member named in the session token. It goes
// when that session does (forgetLastLoaded in pos-stored-session.ts) and is never shown to another.
import { LAST_LOADED_PREFIX, forgetLastLoaded, parseStoredPosSession, readStoredPosSessionRaw } from "./pos-stored-session";
import { tokenIsExpired } from "./session-token";

/** As long as a till session can last, so saved data never outlives the longest sign-in. */
export const LAST_LOADED_MAX_AGE_MS = 12 * 60 * 60 * 1000;

// The table map, menu, orders and kitchen tickets. Bills, payments, refunds, shifts and staff
// attendance are not here on purpose: money is never shown from a saved copy.
const SAVED_READS =
  /^\/(pos\/v1\/(menu|orders\/[^/?]+|outlets\/[^/?]+\/(table-map|orders))|kitchen\/v1\/outlets\/[^/?]+\/(stations|stations\/[^/?]+\/queue|expo|bumped|all-day-summary))$/;

// Changes that answer with the whole order, so the saved order is the one on screen.
const ORDER_WRITES = /^\/pos\/v1\/(orders\/[^/]+\/(lines|combos|status|transfer)(\/|$)|outlets\/[^/]+\/(tables\/[^/]+\/order|counter-orders)$)/;

// On the API's order and ticket lines but not on any till or kitchen screen.
const NOT_SAVED = new Set(["guestId", "guestName", "sessionId"]);

export interface LastLoaded<T = unknown> {
  value: T;
  /** Epoch ms. */
  savedAt: number;
}

/** "restaurant|outlet|staff" from a live session's token, or null. Decoded, not verified: the API is what enforces it. */
function ownerOf(rawSession: string | null): string | null {
  const token = parseStoredPosSession(rawSession)?.token;
  if (!token || tokenIsExpired(token)) return null;
  try {
    const claims = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))) as Record<string, unknown>;
    const ids = [claims.tenantId, claims.outletId, claims.sub];
    return ids.every((id) => typeof id === "string" && id) ? ids.join("|") : null;
  } catch {
    return null;
  }
}

function withoutUnshown(key: string, value: unknown): unknown {
  if (NOT_SAVED.has(key)) return undefined;
  // Uploaded menu photos are inline data: URLs, up to 280 KB each - a full menu would not fit.
  return typeof value === "string" && value.startsWith("data:") ? null : value;
}

/** `rawSession` is the session the request was sent with: an answer that lands after a sign-out is dropped. */
export function rememberAnswer(method: string, apiPath: string, body: unknown, rawSession: string | null): void {
  let path = apiPath;
  if (method !== "GET") {
    const id = (body as { id?: unknown } | null)?.id;
    if (!ORDER_WRITES.test(apiPath) || typeof id !== "string") return;
    path = `/pos/v1/orders/${id}`;
  }
  const owner = ownerOf(rawSession);
  if (!owner || body === null || !SAVED_READS.test(path) || rawSession !== readStoredPosSessionRaw()) return;
  const entry = JSON.stringify({ owner, savedAt: Date.now(), value: body }, withoutUnshown);
  try {
    window.localStorage.setItem(LAST_LOADED_PREFIX + path, entry);
  } catch {
    // ponytail: localStorage holds about 5 MB. When full, start over with this answer; IndexedDB if a real till hits this.
    forgetLastLoaded();
    try {
      window.localStorage.setItem(LAST_LOADED_PREFIX + path, entry);
    } catch {
      // Storage is off: this till has nothing to show without the server, as before.
    }
  }
}

/** The signed-in person's last good answer to this read, or null. */
export function recallAnswer<T>(apiPath: string): LastLoaded<T> | null {
  const owner = ownerOf(readStoredPosSessionRaw());
  if (!owner) return null;
  try {
    const raw = window.localStorage.getItem(LAST_LOADED_PREFIX + apiPath);
    if (!raw) return null;
    const entry = JSON.parse(raw) as LastLoaded<T> & { owner: string };
    if (entry.owner === owner && Math.abs(Date.now() - entry.savedAt) < LAST_LOADED_MAX_AGE_MS) return { value: entry.value, savedAt: entry.savedAt };
    window.localStorage.removeItem(LAST_LOADED_PREFIX + apiPath);
  } catch {
    // Unreadable is the same as not saved.
  }
  return null;
}
