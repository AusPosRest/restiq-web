import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { posApi } from "./api";
import { useLiveLoad } from "./use-live-pos-load";

vi.mock("./api", () => ({ posApi: vi.fn() }));

const mockedPosApi = vi.mocked(posApi);

function setVisibility(state: DocumentVisibilityState) {
  Object.defineProperty(document, "visibilityState", { value: state, configurable: true });
}

// Mirrors use-status-poll.test.ts's flush() - waitFor's own internal polling
// relies on real timers, which fake timers here would stall forever.
async function flush() {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(0);
  });
}

beforeEach(() => {
  vi.useFakeTimers();
  setVisibility("visible");
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  mockedPosApi.mockReset();
});

describe("useLiveLoad", () => {
  it("starts loading, then lands the first fetch", async () => {
    mockedPosApi.mockResolvedValue(["a"]);
    const { result } = renderHook(() => useLiveLoad<string[]>("outlets/o1/table-map", 15000));
    expect(result.current.loading).toBe(true);
    await flush();
    expect(result.current.loading).toBe(false);
    expect(result.current.data).toEqual(["a"]);
    expect(result.current.failed).toBe(false);
  });

  it("sets failed on a failed first load", async () => {
    mockedPosApi.mockRejectedValue(new Error("down"));
    const { result } = renderHook(() => useLiveLoad<string[]>("outlets/o1/table-map", 15000));
    await flush();
    expect(result.current.failed).toBe(true);
    expect(result.current.data).toBeNull();
  });

  it("polls silently every intervalMs, keeping old data with no loading flash", async () => {
    mockedPosApi.mockResolvedValueOnce(["first"]).mockResolvedValueOnce(["second"]);
    const { result } = renderHook(() => useLiveLoad<string[]>("outlets/o1/table-map", 15000));
    await flush();
    expect(result.current.data).toEqual(["first"]);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(15000);
    });

    expect(result.current.loading).toBe(false);
    expect(result.current.data).toEqual(["second"]);
  });

  it("a failed background poll keeps old data and sets stale, cleared on next success", async () => {
    mockedPosApi.mockResolvedValueOnce(["first"]).mockRejectedValueOnce(new Error("down")).mockResolvedValueOnce(["third"]);
    const { result } = renderHook(() => useLiveLoad<string[]>("outlets/o1/table-map", 15000));
    await flush();
    expect(result.current.data).toEqual(["first"]);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(15000);
    });
    expect(result.current.stale).toBe(true);
    expect(result.current.data).toEqual(["first"]);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(15000);
    });
    expect(result.current.stale).toBe(false);
    expect(result.current.data).toEqual(["third"]);
  });

  it("skips a tick while the tab is hidden, and refreshes immediately when it becomes visible again", async () => {
    mockedPosApi.mockResolvedValueOnce(["first"]).mockResolvedValueOnce(["second"]);
    const { result } = renderHook(() => useLiveLoad<string[]>("outlets/o1/table-map", 15000));
    await flush();
    expect(result.current.data).toEqual(["first"]);

    setVisibility("hidden");
    await act(async () => {
      await vi.advanceTimersByTimeAsync(15000);
    });
    expect(mockedPosApi).toHaveBeenCalledTimes(1);

    setVisibility("visible");
    await act(async () => {
      document.dispatchEvent(new Event("visibilitychange"));
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(result.current.data).toEqual(["second"]);
  });

  it("reload() triggers an immediate silent refresh", async () => {
    mockedPosApi.mockResolvedValueOnce(["first"]).mockResolvedValueOnce(["second"]);
    const { result } = renderHook(() => useLiveLoad<string[]>("outlets/o1/table-map", 15000));
    await flush();
    expect(result.current.data).toEqual(["first"]);

    act(() => result.current.reload());
    await flush();
    expect(result.current.data).toEqual(["second"]);
    expect(result.current.loading).toBe(false);
  });
});
