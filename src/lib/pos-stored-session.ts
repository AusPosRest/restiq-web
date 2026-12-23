// restiq-web#608: the app build's POS/KDS session. With no server there is no httpOnly cookie to
// hold the token, so the token and the staff/outlet display from the sign-in response live in
// localStorage (docs/DECISIONS.md ADR-018 covers why that is acceptable inside the app). The hosted
// build never stores anything here: every function below does nothing unless DIRECT_API is on.
import { DIRECT_API, DIRECT_API_URL } from "./direct-api";
import { parsePosStaffDisplay, type PosStaffDisplay } from "./pos-session";

const KEY = "pos:session";
/** restiq-web#610: what the app build saved for this session to show without the server (last-loaded.ts). */
export const LAST_LOADED_PREFIX = "pos:last-loaded:1:";

export interface StoredPosSession extends PosStaffDisplay {
  token: string;
}

const listeners = new Set<() => void>();

/** For useSyncExternalStore: this tab's own sign-in/out, and another tab's through the storage event. */
export function subscribeStoredPosSession(listener: () => void): () => void {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

/** The stored value as written - a string, so useSyncExternalStore gets a stable snapshot. */
export function readStoredPosSessionRaw(): string | null {
  if (!DIRECT_API) return null;
  try {
    return window.localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

/** Null for anything missing or malformed, same checks as the pos_staff cookie plus the token. */
export function parseStoredPosSession(raw: string | null): StoredPosSession | null {
  const display = parsePosStaffDisplay(raw ?? undefined);
  const token = (display as { token?: unknown } | null)?.token;
  return display && typeof token === "string" && token ? { staff: display.staff, outlet: display.outlet, token } : null;
}

/**
 * Deletes everything saved to show without the server. Called wherever a session or a device link
 * ends: sign out, Lock, Clock out, a new sign-in, a session the API or the clock ended, unlinking.
 */
export function forgetLastLoaded(): void {
  if (!DIRECT_API) return;
  try {
    for (const key of Object.keys(window.localStorage)) if (key.startsWith(LAST_LOADED_PREFIX)) window.localStorage.removeItem(key);
  } catch {
    // Storage is off, so nothing was saved.
  }
}

/** Stores the session, or clears it with null. Either way the last person's saved screens go. */
export function saveStoredPosSession(session: StoredPosSession | null): void {
  if (!DIRECT_API) return;
  forgetLastLoaded();
  try {
    if (session) window.localStorage.setItem(KEY, JSON.stringify(session));
    else window.localStorage.removeItem(KEY);
  } catch {
    // Storage is off (private mode): the till cannot stay signed in, and the guard sends it back to the PIN pad.
  }
  listeners.forEach((listener) => listener());
}

/** The bearer header for the app build's API calls. Empty in the hosted build, whose routes add it from the cookie. */
export function posAuthHeaders(): Record<string, string> {
  const token = parseStoredPosSession(readStoredPosSessionRaw())?.token;
  return token ? { authorization: `Bearer ${token}` } : {};
}

/**
 * Sign out, Lock and Clock out. Best effort, like the hosted route (restiq-backend#169): this
 * device is signed out whatever the API says, and the app build does not wait on a dead connection.
 */
export async function posSignOut(): Promise<void> {
  const request = DIRECT_API
    ? fetch(`${DIRECT_API_URL}/pos/v1/auth/logout`, { method: "POST", headers: posAuthHeaders(), signal: AbortSignal.timeout(3000) })
    : fetch("/pos/auth/logout", { method: "POST" });
  await request.catch(() => undefined);
  saveStoredPosSession(null);
}
