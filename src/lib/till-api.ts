// The one request path behind posApi and kdsApi (they were two copies of it).
// restiq-web#610: in the app build it also remembers good answers (last-loaded.ts), hands the
// remembered one to the caller on the error when the server gave no answer, and refuses changes while
// the server cannot be reached. A refused change is never kept or sent later.
import { API_FAILED_MESSAGE, API_UNREACHABLE_MESSAGE, VIEW_ONLY_MESSAGE } from "./api-messages";
import { apiEndpoint, DIRECT_API } from "./direct-api";
import { fetchRetry } from "./fetch-retry";
import { recallAnswer, rememberAnswer, type LastLoaded } from "./last-loaded";
import { posAuthHeaders, readStoredPosSessionRaw } from "./pos-stored-session";
import { checkServer, isServerAnswer, isServerDown, NO_ANSWER_TIMEOUT_MS, reportServer } from "./server-link";
import { leaveIfSessionEnded, SESSION_ENDED_MESSAGE } from "./session-ended";

/** `code` of a change refused because the server cannot be reached. Nothing was sent. */
export const VIEW_ONLY_CODE = "view_only";

export class TillApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: string,
    /** Only when the server gave no answer: what this read returned last time. */
    readonly lastLoaded: LastLoaded | null = null,
  ) {
    super(message);
  }
}

/** What to show instead after a failed read, or null for a real refusal or nothing saved. Callers that must not show old data just don't ask. */
export function lastLoadedFrom<T>(error: unknown): LastLoaded<T> | null {
  return error instanceof TillApiError ? (error.lastLoaded as LastLoaded<T> | null) : null;
}

export async function tillApi<T>(Failure: typeof TillApiError, hostedPath: string, apiPath: string, init?: RequestInit): Promise<T> {
  const method = (init?.method ?? "GET").toUpperCase();
  const isRead = method === "GET";
  if (!isRead && DIRECT_API && isServerDown()) throw new Failure(VIEW_ONLY_MESSAGE, 0, VIEW_ONLY_CODE);

  const rawSession = readStoredPosSessionRaw();
  // A dead connection can hang for minutes. Only give up early when there is something to show instead.
  const signal = init?.signal ?? (isRead && recallAnswer(apiPath) ? AbortSignal.timeout(NO_ANSWER_TIMEOUT_MS) : undefined);
  let res: Response | null = null;
  let body: unknown = null;
  try {
    // restiq-web#608: the app build has no pass-through route - it calls the API itself, with its stored token.
    res = await fetchRetry(apiEndpoint(hostedPath, apiPath), {
      ...init,
      ...(signal && { signal }),
      headers: { "content-type": "application/json", ...posAuthHeaders(), ...init?.headers },
    });
    if (res.status !== 204) body = await res.json().catch(() => null);
    if (signal?.aborted && body === null) res = null; // cut off halfway through the answer
  } catch {
    res = null;
  }

  const answered = res !== null && isServerAnswer(res.status, body);
  if (answered || isRead) reportServer(answered);
  else if (DIRECT_API) void checkServer(); // one lost change does not prove the server is gone - ask before locking the till

  if (res && leaveIfSessionEnded(res, body, "/pos/login")) throw new Failure(SESSION_ENDED_MESSAGE, 401, "unauthorized");
  if (!res?.ok) {
    const error = (body as { error?: { code?: string; message?: string } } | null)?.error;
    throw new Failure(
      error?.message ?? (res ? API_FAILED_MESSAGE : API_UNREACHABLE_MESSAGE),
      res?.status ?? 0,
      error?.code,
      isRead && !answered ? recallAnswer(apiPath) : null,
    );
  }
  rememberAnswer(method, apiPath, body, rawSession);
  return body as T;
}
