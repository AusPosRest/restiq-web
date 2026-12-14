// restiq-web#511: a retry with data on screen keeps that data instead of going back to loading.
import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useOpsLoad } from "./use-ops-load";

const opsApi = vi.fn();
vi.mock("./api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./api")>()),
  opsApi: (path: string) => opsApi(path),
}));

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

beforeEach(() => {
  opsApi.mockReset();
});

describe("useOpsLoad retry (#511)", () => {
  it("keeps the current data and loading false while a retry is in flight, then swaps in the new data", async () => {
    opsApi.mockResolvedValueOnce({ n: 1 });
    const { result } = renderHook(() => useOpsLoad<{ n: number }>("tenants/t1"));
    await waitFor(() => expect(result.current.data).toEqual({ n: 1 }));

    const second = deferred<{ n: number }>();
    opsApi.mockReturnValueOnce(second.promise);
    act(() => result.current.retry());
    expect(result.current.loading).toBe(false);
    expect(result.current.data).toEqual({ n: 1 });

    await act(async () => second.resolve({ n: 2 }));
    expect(result.current.data).toEqual({ n: 2 });
    expect(result.current.loading).toBe(false);
  });

  it("keeps the old data when a background retry fails", async () => {
    opsApi.mockResolvedValueOnce({ n: 1 });
    const { result } = renderHook(() => useOpsLoad<{ n: number }>("tenants/t1"));
    await waitFor(() => expect(result.current.data).toEqual({ n: 1 }));

    const second = deferred<{ n: number }>();
    opsApi.mockReturnValueOnce(second.promise);
    act(() => result.current.retry());
    await act(async () => second.reject(new Error("down")));
    expect(result.current.data).toEqual({ n: 1 });
    expect(result.current.failed).toBe(false);
    expect(result.current.loading).toBe(false);
  });

  it("shows loading again when retrying from the error state", async () => {
    opsApi.mockRejectedValueOnce(new Error("down"));
    const { result } = renderHook(() => useOpsLoad<{ n: number }>("tenants/t1"));
    await waitFor(() => expect(result.current.failed).toBe(true));
    expect(result.current.data).toBeNull();

    const second = deferred<{ n: number }>();
    opsApi.mockReturnValueOnce(second.promise);
    act(() => result.current.retry());
    expect(result.current.loading).toBe(true);
    expect(result.current.failed).toBe(false);

    await act(async () => second.resolve({ n: 2 }));
    expect(result.current.data).toEqual({ n: 2 });
    expect(result.current.loading).toBe(false);
  });
});
