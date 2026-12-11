import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { adminApi } from "@/app/admin/api";
import { posApi } from "@/app/pos/api";
import { fetchRetry, READ_RETRY_DELAYS_MS } from "./fetch-retry";

// vitest.setup.ts switches the retry off for every other test file.
vi.unmock("@/lib/fetch-retry");

const answer = (status: number) => new Response(null, { status });

describe("fetchRetry (restiq-web#486)", () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    fetchMock.mockReset();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  async function settle<T>(promise: Promise<T>): Promise<T> {
    await vi.runAllTimersAsync();
    return promise;
  }

  it("returns a good answer without a second request", async () => {
    fetchMock.mockResolvedValue(answer(200));
    expect((await settle(fetchRetry("/pos/api/tables"))).status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it.each([500, 502, 503, 504])("sends a read again after a %i and returns the good answer", async (status) => {
    fetchMock.mockResolvedValueOnce(answer(status)).mockResolvedValueOnce(answer(200));
    expect((await settle(fetchRetry("/pos/api/tables"))).status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("sends a read again when the request itself fails", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch")).mockResolvedValueOnce(answer(200));
    expect((await settle(fetchRetry("/pos/api/tables"))).status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("gives up after the last try and hands back the failure", async () => {
    fetchMock.mockResolvedValue(answer(502));
    expect((await settle(fetchRetry("/pos/api/tables"))).status).toBe(502);
    expect(fetchMock).toHaveBeenCalledTimes(READ_RETRY_DELAYS_MS.length + 1);
  });

  it("throws the last error when every try fails to connect", async () => {
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));
    const result = fetchRetry("/pos/api/tables");
    const caught = result.catch((error: unknown) => error);
    await vi.runAllTimersAsync();
    expect(await caught).toBeInstanceOf(TypeError);
    expect(fetchMock).toHaveBeenCalledTimes(READ_RETRY_DELAYS_MS.length + 1);
  });

  it.each([401, 403, 404, 409, 422])("does not repeat a read the server refused (%i)", async (status) => {
    fetchMock.mockResolvedValue(answer(status));
    expect((await settle(fetchRetry("/pos/api/tables"))).status).toBe(status);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it.each(["POST", "PUT", "PATCH", "DELETE", "post"])("never repeats a write (%s), whatever the failure", async (method) => {
    fetchMock.mockResolvedValue(answer(502));
    expect((await settle(fetchRetry("/pos/api/orders", { method }))).status).toBe(502);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    fetchMock.mockReset();
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));
    await expect(fetchRetry("/pos/api/orders", { method })).rejects.toBeInstanceOf(TypeError);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("the request helpers retry a failed read and hand back its data", async () => {
    const tables = () => new Response(JSON.stringify({ tables: [] }), { status: 200, headers: { "content-type": "application/json" } });
    fetchMock.mockResolvedValueOnce(answer(502)).mockResolvedValueOnce(tables());
    expect(await settle(posApi("tables"))).toEqual({ tables: [] });
    fetchMock.mockResolvedValueOnce(answer(500)).mockResolvedValueOnce(tables());
    expect(await settle(adminApi("outlets"))).toEqual({ tables: [] });
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  it("the request helpers send a failed write once and report the failure", async () => {
    fetchMock.mockResolvedValue(answer(502));
    await expect(posApi("orders", { method: "POST", body: "{}" })).rejects.toMatchObject({ status: 502 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("does not repeat a read the caller cancelled", async () => {
    const controller = new AbortController();
    controller.abort();
    fetchMock.mockRejectedValue(new DOMException("Aborted", "AbortError"));
    await expect(fetchRetry("/pos/api/tables", { signal: controller.signal })).rejects.toBeInstanceOf(DOMException);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
