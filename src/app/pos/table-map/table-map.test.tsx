import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { HubStatusProvider } from "../hub-status";
import { TableMap } from "./table-map";
import type { RawTableMapEntry } from "./table-map-state";

const push = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push }),
  usePathname: () => "/pos/table-map",
}));

const OUTLET_ID = "outlet-1";
const CURRENT_STAFF_ID = "staff-me";
const CURRENT_STAFF_NAME = "Ravi";

/** A fixture shaped exactly like the real backend's `GET /pos/v1/outlets/:outletId/table-map` array entries. */
function tables(overrides: Partial<RawTableMapEntry>[] = []): RawTableMapEntry[] {
  const base: RawTableMapEntry[] = [
    { tableId: "t1", floorId: "f1", floorName: "Ground Floor", label: "T1", seatCapacity: 2, status: "empty", orderId: null, ownerId: null },
    { tableId: "t9", floorId: "f1", floorName: "Ground Floor", label: "T9", seatCapacity: 4, status: "occupied", orderId: "order-t9", ownerId: "staff-priya", ownerName: "Priya" },
    { tableId: "t4", floorId: "f1", floorName: "Ground Floor", label: "T4", seatCapacity: 4, status: "occupied", orderId: "order-t4", ownerId: CURRENT_STAFF_ID },
  ];
  return overrides.length ? base.map((t, i) => ({ ...t, ...overrides[i] })) : base;
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

function stubFetch(handler: (url: string, init?: RequestInit) => Response) {
  const fetchMock = vi.fn((url: string, init?: RequestInit) => Promise.resolve(handler(url, init)));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

function renderTableMap() {
  return render(<TableMap outletId={OUTLET_ID} currentStaffId={CURRENT_STAFF_ID} currentStaffName={CURRENT_STAFF_NAME} />);
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  push.mockClear();
});

describe("TableMap", () => {
  it("shows a loading skeleton before the table map lands", async () => {
    stubFetch(() => jsonResponse(tables()));
    renderTableMap();
    expect(screen.getByTestId("table-map-loading")).toBeTruthy();
    await waitFor(() => expect(screen.getByTestId("table-map")).toBeTruthy());
  });

  it("fetches the outlet-scoped real endpoint, not the old bare path (regression for #61's 404)", async () => {
    const fetchMock = stubFetch(() => jsonResponse(tables()));
    renderTableMap();
    await waitFor(() => expect(screen.getByTestId("table-map")).toBeTruthy());
    expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining(`/pos/api/outlets/${OUTLET_ID}/table-map`), expect.anything());
  });

  it("shows a retryable error panel when the load fails", async () => {
    stubFetch(() => jsonResponse({ error: { message: "down" } }, 500));
    renderTableMap();
    await waitFor(() => expect(screen.getByTestId("table-map-error")).toBeTruthy());
  });

  it("renders every table with a status color AND a visible text label - color is never the only signal", async () => {
    stubFetch(() => jsonResponse(tables()));
    renderTableMap();
    await waitFor(() => expect(screen.getByTestId("table-map")).toBeTruthy());

    const empty = screen.getByTestId("table-tile-t1");
    expect(within(empty).getByTestId("table-tile-status-t1").textContent).toBe("Available");
    expect(empty.dataset.status).toBe("empty");

    const occupied = screen.getByTestId("table-tile-t9");
    expect(within(occupied).getByTestId("table-tile-status-t9").textContent).toBe("Occupied");
    expect(occupied.dataset.status).toBe("occupied");
  });

  it("shows the signed-in staff member's name from the server-resolved session, not a fetched field", async () => {
    stubFetch(() => jsonResponse(tables()));
    renderTableMap();
    await waitFor(() => expect(screen.getByTestId("table-map")).toBeTruthy());
    expect(screen.getByTestId("current-staff").textContent).toContain(CURRENT_STAFF_NAME);
  });

  it("shows the real floor name in the group heading, never the raw floorId UUID (regression for #96)", async () => {
    stubFetch(() =>
      jsonResponse(tables([{ floorId: "01a06107-0000-4000-8000-000000000001", floorName: "Ground Floor" }])),
    );
    renderTableMap();
    await waitFor(() => expect(screen.getByTestId("table-map")).toBeTruthy());

    const heading = screen.getByTestId("floor-group-01a06107-0000-4000-8000-000000000001");
    expect(heading.textContent).toContain("Ground Floor");
    expect(heading.textContent).not.toContain("01a06107");
  });

  it("links to Open & Held Orders (CAP-5) - reachable from anywhere per EXPERIENCE.md's IA", async () => {
    stubFetch(() => jsonResponse(tables()));
    renderTableMap();
    await waitFor(() => expect(screen.getByTestId("table-map")).toBeTruthy());

    expect(screen.getByTestId("table-map-open-orders-link")).toHaveProperty(
      "href",
      expect.stringContaining("/pos/open-orders"),
    );
  });

  it("links to Payments from the header (#470)", async () => {
    stubFetch(() => jsonResponse(tables()));
    renderTableMap();
    await waitFor(() => expect(screen.getByTestId("table-map")).toBeTruthy());
    expect(screen.getByTestId("table-map-payments-link")).toHaveProperty("href", expect.stringContaining("/pos/payments"));
  });

  it("starts a new order when an empty table is tapped, posting to the real outlet/table-scoped route", async () => {
    const user = userEvent.setup();
    const startedOrder = { id: "order-new", tenantId: "t", outletId: OUTLET_ID, tableId: "t1", ownerId: CURRENT_STAFF_ID, status: "open", tokenNumber: null, createdAt: "now", updatedAt: "now", lines: [] };
    const fetchMock = stubFetch((url) => {
      if (url.endsWith(`/pos/api/outlets/${OUTLET_ID}/table-map`)) return jsonResponse(tables());
      if (url.endsWith(`/pos/api/outlets/${OUTLET_ID}/tables/t1/order`)) return jsonResponse(startedOrder);
      throw new Error(`unexpected fetch ${url}`);
    });
    renderTableMap();
    await waitFor(() => expect(screen.getByTestId("table-map")).toBeTruthy());

    await user.click(screen.getByTestId("table-tile-t1"));

    await waitFor(() => expect(push).toHaveBeenCalledWith("/pos/orders?orderId=order-new"));
    const startCall = fetchMock.mock.calls.find(([url]) => (url as string).endsWith(`/tables/t1/order`));
    expect((startCall?.[1] as RequestInit | undefined)?.method).toBe("POST");
  });

  it("shows the hub's 423 offline_locked message when new sales are locked (restiq-web#437)", async () => {
    const user = userEvent.setup();
    const message = "New sales are paused until this till syncs. You can still close open bills.";
    stubFetch((url) => {
      if (url.endsWith(`/pos/api/outlets/${OUTLET_ID}/table-map`)) return jsonResponse(tables());
      if (url.endsWith(`/tables/t1/order`)) return jsonResponse({ error: { code: "offline_locked", message } }, 423);
      throw new Error(`unexpected fetch ${url}`);
    });
    renderTableMap();
    await user.click(await screen.findByTestId("table-tile-t1"));
    expect((await screen.findByTestId("table-map-action-error")).textContent).toContain(message);
    expect(push).not.toHaveBeenCalled();
  });

  it("on a shop hub, the table map header shows the offline pill and the /pos layout shows the lock banner (restiq-web#437)", async () => {
    const hub = { online: false, lastSyncAt: "2026-11-13T10:00:00.000Z", outboxDepth: 7, mustSyncBefore: "2026-11-14T10:00:00.000Z", locked: true, lockReason: "offline_limit", rejections: 0, orphans: 0 };
    stubFetch((url) => {
      if (url.endsWith(`/pos/api/outlets/${OUTLET_ID}/table-map`)) return jsonResponse(tables());
      if (url === "/pos/api/hub/status") return jsonResponse(hub);
      return jsonResponse({ error: { code: "forbidden", message: "no" } }, 403);
    });
    render(
      <HubStatusProvider>
        <TableMap outletId={OUTLET_ID} currentStaffId={CURRENT_STAFF_ID} currentStaffName={CURRENT_STAFF_NAME} />
      </HubStatusProvider>,
    );
    await waitFor(() => expect(screen.getByTestId("pos-header-status").textContent).toBe("Offline · 7 sales waiting to sync"));
    expect(screen.getByTestId("pos-hub-lock-banner").getAttribute("data-reason")).toBe("offline_limit");
  });

  it("off a hub (404), the table map header keeps the browser connectivity pill and no banner", async () => {
    stubFetch((url) => {
      if (url.endsWith(`/pos/api/outlets/${OUTLET_ID}/table-map`)) return jsonResponse(tables());
      return jsonResponse({ error: { code: "not_found", message: "Cannot GET" } }, 404);
    });
    render(
      <HubStatusProvider>
        <TableMap outletId={OUTLET_ID} currentStaffId={CURRENT_STAFF_ID} currentStaffName={CURRENT_STAFF_NAME} />
      </HubStatusProvider>,
    );
    await waitFor(() => expect(screen.getByTestId("table-map")).toBeTruthy());
    expect(screen.getByTestId("pos-header-status").getAttribute("data-hub")).toBeNull();
    expect(screen.queryByTestId("pos-hub-lock-banner")).toBeNull();
  });

  it("reflects the server's real owner after a get-or-claim race (openOrClaimTable can return a pre-existing order owned by someone else), requiring transfer on a second tap instead of a silent open", async () => {
    const user = userEvent.setup();
    const claimedOrder = { id: "order-t1", tenantId: "t", outletId: OUTLET_ID, tableId: "t1", ownerId: "staff-other", ownerName: "Other", status: "open", tokenNumber: null, createdAt: "now", updatedAt: "now", lines: [] };
    const fetchMock = stubFetch((url) => {
      if (url.endsWith(`/pos/api/outlets/${OUTLET_ID}/table-map`)) return jsonResponse(tables());
      if (url.endsWith(`/pos/api/outlets/${OUTLET_ID}/tables/t1/order`)) return jsonResponse(claimedOrder);
      throw new Error(`unexpected fetch ${url}`);
    });
    renderTableMap();
    await waitFor(() => expect(screen.getByTestId("table-map")).toBeTruthy());

    await user.click(screen.getByTestId("table-tile-t1"));
    await waitFor(() => expect(push).toHaveBeenCalledWith("/pos/orders?orderId=order-t1"));
    push.mockClear();

    // A second tap on the same tile must resolve from the tile's own local
    // state, which should now carry the server's real ownerId (staff-other),
    // not the tapping staff - so this tap goes through the transfer flow
    // instead of silently reopening the order as if the tapper owned it.
    await user.click(screen.getByTestId("table-tile-t1"));

    expect(push).not.toHaveBeenCalled();
    const dialog = await screen.findByTestId("transfer-ownership-dialog");
    expect(dialog.textContent).toContain("Other");
    expect(dialog.textContent).not.toContain("staff-other");
    expect(fetchMock.mock.calls.filter(([url]) => (url as string).endsWith(`/tables/t1/order`))).toHaveLength(1);
  });

  it("opens directly when the current staff member already owns the table", async () => {
    const user = userEvent.setup();
    stubFetch(() => jsonResponse(tables()));
    renderTableMap();
    await waitFor(() => expect(screen.getByTestId("table-map")).toBeTruthy());

    await user.click(screen.getByTestId("table-tile-t4"));

    expect(push).toHaveBeenCalledWith("/pos/orders?orderId=order-t4");
    expect(screen.queryByTestId("transfer-ownership-dialog")).toBeNull();
  });

  it("shows the owner's name (never their id) and the transfer action instead of opening someone else's table directly (SE-22)", async () => {
    const user = userEvent.setup();
    stubFetch(() => jsonResponse(tables()));
    renderTableMap();
    await waitFor(() => expect(screen.getByTestId("table-map")).toBeTruthy());

    await user.click(screen.getByTestId("table-tile-t9"));

    expect(push).not.toHaveBeenCalled();
    const dialog = await screen.findByTestId("transfer-ownership-dialog");
    expect(dialog.textContent).toContain("Priya");
    expect(dialog.textContent).not.toContain("staff-priya");
  });

  it("completing a transfer sends newOwnerStaffId (the real TransferOrderDto requires it) and opens the order", async () => {
    const user = userEvent.setup();
    const transferred = { id: "order-t9", tenantId: "t", outletId: OUTLET_ID, tableId: "t9", ownerId: CURRENT_STAFF_ID, status: "open", tokenNumber: null, createdAt: "now", updatedAt: "now", lines: [] };
    const fetchMock = stubFetch((url) => {
      if (url.endsWith(`/pos/api/outlets/${OUTLET_ID}/table-map`)) return jsonResponse(tables());
      if (url.endsWith("/pos/api/orders/order-t9/transfer")) return jsonResponse(transferred);
      throw new Error(`unexpected fetch ${url}`);
    });
    renderTableMap();
    await waitFor(() => expect(screen.getByTestId("table-map")).toBeTruthy());

    await user.click(screen.getByTestId("table-tile-t9"));
    await screen.findByTestId("transfer-ownership-dialog");
    await user.click(screen.getByTestId("transfer-confirm"));

    await waitFor(() => expect(screen.queryByTestId("transfer-ownership-dialog")).toBeNull());
    expect(push).toHaveBeenCalledWith("/pos/orders?orderId=order-t9");
    const transferCall = fetchMock.mock.calls.find(([url]) => (url as string).endsWith("/orders/order-t9/transfer"));
    expect(JSON.parse((transferCall?.[1] as RequestInit).body as string)).toEqual({ newOwnerStaffId: CURRENT_STAFF_ID });
  });

  it("cancelling the transfer dialog leaves the table untouched", async () => {
    const user = userEvent.setup();
    const fetchMock = stubFetch(() => jsonResponse(tables()));
    renderTableMap();
    await waitFor(() => expect(screen.getByTestId("table-map")).toBeTruthy());

    await user.click(screen.getByTestId("table-tile-t9"));
    await screen.findByTestId("transfer-ownership-dialog");
    await user.click(screen.getByTestId("transfer-cancel"));

    expect(screen.queryByTestId("transfer-ownership-dialog")).toBeNull();
    expect(push).not.toHaveBeenCalled();
    // only the initial table-map GET happened - no transfer request was fired.
    // (the header's TEST-badge lookup, restiq-web#346, is not a table request)
    expect(fetchMock.mock.calls.filter(([url]) => !String(url).endsWith("/pos/api/tenant"))).toHaveLength(1);
  });
});

describe("TableMap - abandoned QR sessions (CU-26)", () => {
  it("offers Reset table for an empty table whose guests joined but never ordered, after a confirm", async () => {
    const user = userEvent.setup();
    let closed = 0;
    stubFetch((url, init) => {
      if (url.endsWith("/pos/api/tables/t1/close-session") && init?.method === "POST") {
        closed += 1;
        return jsonResponse({ closed: true });
      }
      return jsonResponse(tables([{ guestSessionOpen: true }]));
    });
    renderTableMap();
    const reset = await screen.findByTestId("table-reset-t1");
    expect(reset.textContent).toBe("Reset table T1");

    // restiq-web#551: asks in the page, not with the browser's confirm pop-up.
    const confirm = vi.spyOn(window, "confirm");
    await user.click(reset);
    expect(screen.getByTestId("table-reset-confirm-panel").textContent).toContain("Reset table T1?");
    await user.click(screen.getByTestId("table-reset-cancel"));
    expect(closed).toBe(0);
    expect(screen.queryByTestId("table-reset-confirm-panel")).toBeNull();
    await user.click(screen.getByTestId("table-reset-t1"));
    await user.click(screen.getByTestId("table-reset-confirm"));
    await waitFor(() => expect(screen.queryByTestId("table-reset-t1")).toBeNull());
    expect(closed).toBe(1);
    expect(confirm).not.toHaveBeenCalled();
    confirm.mockRestore();
  });
});

describe("TableMap - keeps itself fresh (restiq-web#472)", () => {
  const tableCalls = (fetchMock: ReturnType<typeof stubFetch>) => fetchMock.mock.calls.filter(([url]) => url.endsWith("/table-map")).length;
  const tick = (ms = 10_000) => act(() => vi.advanceTimersByTimeAsync(ms));
  const status = (id: string) => screen.getByTestId(`table-tile-status-${id}`).textContent;

  function setVisibility(state: DocumentVisibilityState) {
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => state });
  }

  async function renderWithFakeTimers() {
    vi.useFakeTimers();
    renderTableMap();
    await tick(0);
  }

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    setVisibility("visible");
  });

  it("picks up a table opened elsewhere every 10 s without a skeleton, and keeps the last data if a refresh fails", async () => {
    let response = () => jsonResponse(tables());
    stubFetch(() => response());
    await renderWithFakeTimers();
    expect(status("t1")).toBe("Available");

    response = () => jsonResponse(tables([{ status: "occupied", orderId: "order-t1", ownerId: "staff-priya" }]));
    await tick();
    expect(status("t1")).toBe("Occupied");
    expect(screen.queryByTestId("table-map-loading")).toBeNull();

    response = () => jsonResponse({ error: { message: "down" } }, 500);
    await tick();
    expect(status("t1")).toBe("Occupied");
    expect(screen.queryByTestId("table-map-error")).toBeNull();
  });

  it("does not poll while hidden, refetches on becoming visible, and stops on unmount", async () => {
    const fetchMock = stubFetch(() => jsonResponse(tables()));
    await renderWithFakeTimers();

    setVisibility("hidden");
    await tick(30_000);
    expect(tableCalls(fetchMock)).toBe(1);

    setVisibility("visible");
    await act(async () => void document.dispatchEvent(new Event("visibilitychange")));
    expect(tableCalls(fetchMock)).toBe(2);

    cleanup();
    await tick(30_000);
    expect(tableCalls(fetchMock)).toBe(2);
  });

  it("does not stack requests while the previous one is still running", async () => {
    let calls = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn((url: string) => {
        if (!url.endsWith("/table-map")) return Promise.resolve(jsonResponse({}, 404));
        calls += 1;
        return calls === 1 ? Promise.resolve(jsonResponse(tables())) : new Promise<Response>(() => undefined);
      }),
    );
    await renderWithFakeTimers();
    await tick(40_000);
    expect(calls).toBe(2);
  });

  it("holds off while the transfer dialog is open, which offers payment without a transfer", async () => {
    const fetchMock = stubFetch(() => jsonResponse(tables()));
    await renderWithFakeTimers();

    fireEvent.click(screen.getByTestId("table-tile-t9"));
    const link = screen.getByTestId("transfer-take-payment");
    expect(link.getAttribute("href")).toBe("/pos/orders/settle?orderId=order-t9");
    await tick(30_000);
    expect(tableCalls(fetchMock)).toBe(1);
    expect(fetchMock.mock.calls.some(([url]) => url.endsWith("/transfer"))).toBe(false);

    fireEvent.click(screen.getByTestId("transfer-cancel"));
    await tick();
    expect(tableCalls(fetchMock)).toBe(2);
  });
});
