// restiq-web#610: can this till or kitchen screen reach the server right now? navigator.onLine only
// knows about the device's own network, so the answer comes from the requests themselves: till-api.ts
// reports each outcome here. While nothing answers, one light request goes out every few seconds, so
// everything recovers by itself, whatever screen is open. The hosted build only needs that while the
// pill is on screen.
import { useSyncExternalStore } from "react";
import { apiEndpoint, DIRECT_API } from "./direct-api";
import { posAuthHeaders } from "./pos-stored-session";

export const LINK_CHECK_MS = 3_000;
export const NO_ANSWER_TIMEOUT_MS = 8_000;

let down = false;
let timer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();

const NOT_FROM_API: ReadonlySet<unknown> = new Set([undefined, "upstream_unreachable", "error"]);

/**
 * False when the response did not come from the API: a gateway's own error page, or the hosted
 * site's route saying it could not reach the API or got such a page (src/app/pos/api/[...path]/route.ts).
 * Any other JSON error is the API's own answer.
 */
export function isServerAnswer(status: number, body: unknown): boolean {
  return status < 502 || !NOT_FROM_API.has((body as { error?: { code?: unknown } } | null)?.error?.code);
}

export function isServerDown(): boolean {
  return down;
}

export function reportServer(answered: boolean): void {
  const changed = down === answered;
  down = !answered;
  clearTimeout(timer);
  timer = undefined;
  checkLater();
  if (changed) listeners.forEach((listener) => listener());
}

function checkLater(): void {
  if (down && timer === undefined && (DIRECT_API || listeners.size > 0)) timer = setTimeout(() => void checkServer(), LINK_CHECK_MS);
}

/** Asks for hub/status: the cloud answers it without touching the database (404), a shop hub with its status. */
export async function checkServer(): Promise<void> {
  try {
    const res = await fetch(apiEndpoint("/pos/api/hub/status", "/pos/v1/hub/status"), {
      cache: "no-store",
      headers: posAuthHeaders(),
      signal: AbortSignal.timeout(NO_ANSWER_TIMEOUT_MS),
    });
    reportServer(isServerAnswer(res.status, res.status >= 502 ? await res.json().catch(() => null) : null));
  } catch {
    reportServer(false);
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  checkLater();
  return () => void listeners.delete(listener);
}

/** True while the server cannot be reached (either build). */
export function useServerDown(): boolean {
  return useSyncExternalStore(subscribe, isServerDown, () => false);
}

/** True while the app build shows what it loaded last and refuses changes. Never in the hosted build. */
export function useViewOnly(): boolean {
  return useServerDown() && DIRECT_API;
}
