// restiq-web#610, hosted build: the pill follows the server, and nothing else changes - nothing is
// saved and changes are still tried. The app build is in src/app/pos/view-only.test.tsx.
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { OfflineIndicatorPill } from "@/app/pos/(shell)/status/offline-indicator-pill";
import { posApi } from "@/app/pos/api";
import { LINK_CHECK_MS, reportServer } from "./server-link";

const fetchMock = vi.fn<typeof fetch>();
const answer = (status: number, body: unknown = {}) => new Response(status === 204 ? null : JSON.stringify(body), { status });
const pill = () => screen.getByTestId("pos-connectivity-status-pill").textContent;

beforeEach(() => {
  vi.useFakeTimers();
  window.localStorage.clear();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  cleanup();
  reportServer(true);
  fetchMock.mockReset();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("the connectivity pill (hosted build)", () => {
  it("stops saying Online when requests get no answer, and goes back by itself", async () => {
    render(<OfflineIndicatorPill />);
    expect(pill()).toBe("Online");
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));
    await act(() => posApi("menu").catch(() => undefined));
    expect(pill()).toBe("Can't reach server");
    await act(() => vi.advanceTimersByTimeAsync(LINK_CHECK_MS));
    expect(pill()).toBe("Can't reach server");
    fetchMock.mockResolvedValue(answer(204));
    await act(() => vi.advanceTimersByTimeAsync(LINK_CHECK_MS));
    expect(fetchMock.mock.lastCall?.[0]).toBe("/pos/api/hub/status");
    expect(pill()).toBe("Online");
    fetchMock.mockClear();
    await act(() => vi.advanceTimersByTimeAsync(LINK_CHECK_MS * 5));
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    ["this site cannot reach the API", 502, { error: { code: "upstream_unreachable", message: "x" } }, "Can't reach server"],
    ["the API itself refuses", 503, { error: { code: "locked", message: "x" } }, "Online"],
    ["the API itself fails", 500, { error: { code: "internal", message: "x" } }, "Online"],
  ])("when %s", async (_name, status, body, expected) => {
    render(<OfflineIndicatorPill />);
    fetchMock.mockResolvedValue(answer(status, body));
    await act(() => posApi("menu").catch(() => undefined));
    expect(pill()).toBe(expected);
  });

  it("saves nothing and still tries a change", async () => {
    fetchMock.mockResolvedValue(answer(200, { items: [] }));
    await posApi("menu");
    expect(window.localStorage.length).toBe(0);
    reportServer(false);
    await posApi("orders/o-1/status", { method: "PATCH" });
    expect(fetchMock).toHaveBeenLastCalledWith("/pos/api/orders/o-1/status", expect.objectContaining({ method: "PATCH" }));
  });
});
