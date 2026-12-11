// restiq-web#486: on Cloudflare's Free plan a share of requests lands on a broken Worker instance and
// answers 500/502/503. A read is safe to send again, and a fresh request usually lands
// on a healthy instance, so reads get three more tries before the caller sees the failure. Measured on
// production on 11 Dec 2026 with 1 request in 5 failing: one try 43 of 200 failed, three tries 2, four tries 0.
// Writes are never repeated here: a second copy could add a line or take a payment twice.
// ponytail: fixed short delays, no backoff or jitter - add them if retries ever pile up on a real outage.
const RETRY_STATUSES: ReadonlySet<number> = new Set([500, 502, 503, 504]);
export const READ_RETRY_DELAYS_MS: readonly number[] = [150, 400, 800];

export async function fetchRetry(input: string, init?: RequestInit): Promise<Response> {
  const delays = (init?.method ?? "GET").toUpperCase() === "GET" ? READ_RETRY_DELAYS_MS : [];
  for (let attempt = 0; ; attempt++) {
    const last = attempt >= delays.length;
    try {
      const res = await fetch(input, init);
      if (last || !RETRY_STATUSES.has(res.status)) return res;
    } catch (error) {
      // A request the caller cancelled is not a failure to retry.
      if (last || init?.signal?.aborted) throw error;
    }
    await new Promise((resolve) => setTimeout(resolve, delays[attempt]));
  }
}
