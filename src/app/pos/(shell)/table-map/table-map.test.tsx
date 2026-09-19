import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TableMap } from "./table-map";
import type { RawFloorOrder } from "./live-floor-state";
import type { RawTableMapEntry } from "./table-map-state";

const push = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push }),
}));

const OUTLET_ID = "outlet-1";
const CURRENT_STAFF_ID = "staff-me";
const CURRENT_STAFF_NAME = "Ravi";

/** A fixture shaped exactly like the real backend's `GET /pos/v1/outlets/:outletId/table-map` array entries. */
function tables(overrides: Partial<RawTableMapEntry>[] = []): RawTableMapEntry[] {
  const base: RawTableMapEntry[] = [
    { tableId: "t1", floorId: "f1", floorName: "Ground Floor", label: "T1", seatCapacity: 2, status: "empty", orderId: null, ownerId: null },
    { tableId: "t9", floorId: "f1", floorName: "Ground Floor", label: "T9", seatCapacity: 4, status: "occupied", orderId: "order-t9", ownerId: "staff-priya" },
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

/** Routes the table-map/orders GETs through fixtures, any other call through `handler`. */
function stubOutlet(tableEntries: RawTableMapEntry[], orderEntries: RawFloorOrder[], handler: (url: string, init?: RequestInit) => Response = () => {
  throw new Error("unexpected fetch");
}) {
  return stubFetch((url, init) => {
    if (url.endsWith(`/pos/api/outlets/${OUTLET_ID}/table-map`)) return jsonResponse(tableEntries);
    if (url.endsWith(`/pos/api/outlets/${OUTLET_ID}/orders`)) return jsonResponse(orderEntries);
    // The quick panel reads the order and menu for its line list - not under test here, so a plain 404.
    if (init?.method === undefined && (url.endsWith("/pos/api/menu") || /\/pos\/api\/orders\/[^/]+$/.test(url))) return jsonResponse({ error: { message: "n/a" } }, 404);
    return handler(url, init);
  });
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
    stubOutlet(tables(), []);
    renderTableMap();
    expect(screen.getByTestId("table-map-loading")).toBeTruthy();
    await waitFor(() => expect(screen.getByTestId("table-map")).toBeTruthy());
  });

  it("fetches the outlet-scoped real endpoints, not the old bare path (regression for #61's 404)", async () => {
    const fetchMock = stubOutlet(tables(), []);
    renderTableMap();
    await waitFor(() => expect(screen.getByTestId("table-map")).toBeTruthy());
    expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining(`/pos/api/outlets/${OUTLET_ID}/table-map`), expect.anything());
    expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining(`/pos/api/outlets/${OUTLET_ID}/orders`), expect.anything());
  });

  it("shows a retryable error panel when the table-map load fails", async () => {
    stubFetch((url) => (url.includes("/table-map") ? jsonResponse({ error: { message: "down" } }, 500) : jsonResponse([])));
    renderTableMap();
    await waitFor(() => expect(screen.getByTestId("table-map-error")).toBeTruthy());
  });

  it("still renders the tiles when the orders read fails, with a hint that live details are unavailable", async () => {
    stubFetch((url) => (url.includes("/orders") ? jsonResponse({ error: { message: "down" } }, 500) : jsonResponse(tables())));
    renderTableMap();
    await waitFor(() => expect(screen.getByTestId("table-map")).toBeTruthy());
    expect(screen.getByTestId("table-tile-t1")).toBeTruthy();
    expect(screen.getByTestId("floor-orders-hint")).toBeTruthy();
  });

  it("renders every tile with a status color AND a visible text label - color is never the only signal", async () => {
    stubOutlet(tables(), []);
    renderTableMap();
    await waitFor(() => expect(screen.getByTestId("table-map")).toBeTruthy());

    const available = screen.getByTestId("table-tile-t1");
    expect(within(available).getByTestId("table-tile-status-t1").textContent).toBe("Available");
    expect(available.dataset.status).toBe("available");

    // t9 has no matching /orders entry - table-map still says occupied, so the
    // tile falls back to "open" (occupied-without-detail), not "available".
    const occupied = screen.getByTestId("table-tile-t9");
    expect(within(occupied).getByTestId("table-tile-status-t9").textContent).toBe("Taking order");
    expect(occupied.dataset.status).toBe("open");
  });

  it("shows elapsed time and the running total for an occupied table with a live order", async () => {
    const order: RawFloorOrder = {
      id: "order-t9",
      tableId: "t9",
      tableLabel: "T9",
      ownerId: "staff-priya",
      status: "sent",
      createdAt: new Date(Date.now() - 12 * 60000).toISOString(),
      lines: [{ quantity: 2, unitPriceMinor: 5000, modifiers: [] }],
    };
    stubOutlet(tables(), [order]);
    renderTableMap();
    await waitFor(() => expect(screen.getByTestId("table-map")).toBeTruthy());

    const tile = screen.getByTestId("table-tile-t9");
    expect(within(tile).getByTestId("table-tile-elapsed-t9").textContent).toContain("12 min");
    expect(within(tile).getByTestId("table-tile-total-t9").textContent).toContain("100.00");
  });

  it("takes over a guest QR order from the quick panel, no confirmation dialog", async () => {
    const user = userEvent.setup();
    const qrOrder: RawFloorOrder = {
      id: "order-qr",
      tableId: "t1",
      tableLabel: "T1",
      ownerId: null,
      status: "open",
      createdAt: new Date().toISOString(),
      lines: [],
    };
    const claimed = { id: "order-qr", tenantId: "t", outletId: OUTLET_ID, tableId: "t1", ownerId: CURRENT_STAFF_ID, status: "open", tokenNumber: null, createdAt: "now", updatedAt: "now", lines: [] };
    const fetchMock = stubOutlet(tables(), [qrOrder], (url) => {
      if (url.endsWith("/pos/api/orders/order-qr/transfer")) return jsonResponse(claimed);
      throw new Error(`unexpected fetch ${url}`);
    });
    renderTableMap();
    await waitFor(() => expect(screen.getByTestId("table-map")).toBeTruthy());
    expect(screen.getByTestId("table-tile-status-t1").textContent).toBe("QR order");

    await user.click(screen.getByTestId("table-tile-t1"));
    await user.click(await screen.findByTestId("quick-panel-takeover"));

    expect(screen.queryByTestId("transfer-ownership-dialog")).toBeNull();
    await waitFor(() => expect(push).toHaveBeenCalledWith("/pos/orders/order-qr"));
    const transferCall = fetchMock.mock.calls.find(([url]) => (url as string).endsWith("/orders/order-qr/transfer"));
    expect(JSON.parse((transferCall?.[1] as RequestInit).body as string)).toEqual({ newOwnerStaffId: CURRENT_STAFF_ID });
  });

  it("starts a new order when an empty table is tapped, posting to the real outlet/table-scoped route", async () => {
    const user = userEvent.setup();
    const startedOrder = { id: "order-new", tenantId: "t", outletId: OUTLET_ID, tableId: "t1", ownerId: CURRENT_STAFF_ID, status: "open", tokenNumber: null, createdAt: "now", updatedAt: "now", lines: [] };
    const fetchMock = stubOutlet(tables(), [], (url) => {
      if (url.endsWith(`/pos/api/outlets/${OUTLET_ID}/tables/t1/order`)) return jsonResponse(startedOrder);
      throw new Error(`unexpected fetch ${url}`);
    });
    renderTableMap();
    await waitFor(() => expect(screen.getByTestId("table-map")).toBeTruthy());

    await user.click(screen.getByTestId("table-tile-t1"));

    await waitFor(() => expect(push).toHaveBeenCalledWith("/pos/orders/order-new"));
    const startCall = fetchMock.mock.calls.find(([url]) => (url as string).endsWith(`/tables/t1/order`));
    expect((startCall?.[1] as RequestInit | undefined)?.method).toBe("POST");
  });

  it("reflects the server's real owner after a get-or-claim race, requiring transfer on a second tap instead of a silent open", async () => {
    const user = userEvent.setup();
    const claimedOrder = { id: "order-t1", tenantId: "t", outletId: OUTLET_ID, tableId: "t1", ownerId: "staff-other", status: "open", tokenNumber: null, createdAt: "now", updatedAt: "now", lines: [] };
    const fetchMock = stubOutlet(tables(), [], (url) => {
      if (url.endsWith(`/pos/api/outlets/${OUTLET_ID}/tables/t1/order`)) return jsonResponse(claimedOrder);
      throw new Error(`unexpected fetch ${url}`);
    });
    renderTableMap();
    await waitFor(() => expect(screen.getByTestId("table-map")).toBeTruthy());

    await user.click(screen.getByTestId("table-tile-t1"));
    await waitFor(() => expect(push).toHaveBeenCalledWith("/pos/orders/order-t1"));
    push.mockClear();

    await user.click(screen.getByTestId("table-tile-t1"));
    await user.click(await screen.findByTestId("quick-panel-takeover"));

    expect(push).not.toHaveBeenCalled();
    const dialog = await screen.findByTestId("transfer-ownership-dialog");
    expect(dialog.textContent).toContain("staff-other");
    expect(fetchMock.mock.calls.filter(([url]) => (url as string).endsWith(`/tables/t1/order`))).toHaveLength(1);
  });

  it("opens directly when the current staff member already owns the table", async () => {
    const user = userEvent.setup();
    stubOutlet(tables(), []);
    renderTableMap();
    await waitFor(() => expect(screen.getByTestId("table-map")).toBeTruthy());

    await user.click(screen.getByTestId("table-tile-t4"));
    await user.click(await screen.findByTestId("quick-panel-open"));

    expect(push).toHaveBeenCalledWith("/pos/orders/order-t4");
    expect(screen.queryByTestId("transfer-ownership-dialog")).toBeNull();
  });

  it("shows the raw owner id and the transfer action instead of opening someone else's table directly", async () => {
    const user = userEvent.setup();
    stubOutlet(tables(), []);
    renderTableMap();
    await waitFor(() => expect(screen.getByTestId("table-map")).toBeTruthy());

    await user.click(screen.getByTestId("table-tile-t9"));
    await user.click(await screen.findByTestId("quick-panel-takeover"));

    expect(push).not.toHaveBeenCalled();
    const dialog = await screen.findByTestId("transfer-ownership-dialog");
    expect(dialog.textContent).toContain("staff-priya");
  });

  it("completing a transfer sends newOwnerStaffId and opens the order", async () => {
    const user = userEvent.setup();
    const transferred = { id: "order-t9", tenantId: "t", outletId: OUTLET_ID, tableId: "t9", ownerId: CURRENT_STAFF_ID, status: "open", tokenNumber: null, createdAt: "now", updatedAt: "now", lines: [] };
    const fetchMock = stubOutlet(tables(), [], (url) => {
      if (url.endsWith("/pos/api/orders/order-t9/transfer")) return jsonResponse(transferred);
      throw new Error(`unexpected fetch ${url}`);
    });
    renderTableMap();
    await waitFor(() => expect(screen.getByTestId("table-map")).toBeTruthy());

    await user.click(screen.getByTestId("table-tile-t9"));
    await user.click(await screen.findByTestId("quick-panel-takeover"));
    await screen.findByTestId("transfer-ownership-dialog");
    await user.click(screen.getByTestId("transfer-confirm"));

    await waitFor(() => expect(screen.queryByTestId("transfer-ownership-dialog")).toBeNull());
    expect(push).toHaveBeenCalledWith("/pos/orders/order-t9");
    const transferCall = fetchMock.mock.calls.find(([url]) => (url as string).endsWith("/orders/order-t9/transfer"));
    expect(JSON.parse((transferCall?.[1] as RequestInit).body as string)).toEqual({ newOwnerStaffId: CURRENT_STAFF_ID });
  });

  it("cancelling the transfer dialog leaves the table untouched", async () => {
    const user = userEvent.setup();
    const fetchMock = stubOutlet(tables(), []);
    renderTableMap();
    await waitFor(() => expect(screen.getByTestId("table-map")).toBeTruthy());

    await user.click(screen.getByTestId("table-tile-t9"));
    await user.click(await screen.findByTestId("quick-panel-takeover"));
    await screen.findByTestId("transfer-ownership-dialog");
    await user.click(screen.getByTestId("transfer-cancel"));

    expect(screen.queryByTestId("transfer-ownership-dialog")).toBeNull();
    expect(push).not.toHaveBeenCalled();
    expect(fetchMock.mock.calls.filter(([url]) => (url as string).endsWith("/transfer"))).toHaveLength(0);
  });

  it("filters tiles with the segmented filter bar and the search box", async () => {
    const user = userEvent.setup();
    stubOutlet(tables(), []);
    renderTableMap();
    await waitFor(() => expect(screen.getByTestId("table-map")).toBeTruthy());

    await user.click(screen.getByTestId("floor-filter-toggle"));
    await user.click(screen.getByTestId("floor-filter-mine"));
    expect(screen.queryByTestId("table-tile-t1")).toBeNull();
    expect(screen.queryByTestId("table-tile-t9")).toBeNull();
    expect(screen.getByTestId("table-tile-t4")).toBeTruthy();

    await user.click(screen.getByTestId("floor-filter-all"));
    await user.type(screen.getByTestId("floor-search"), "T9");
    expect(screen.queryByTestId("table-tile-t1")).toBeNull();
    expect(screen.getByTestId("table-tile-t9")).toBeTruthy();
  });

  it("shows no tables match when a filter/search combination narrows to nothing", async () => {
    const user = userEvent.setup();
    stubOutlet(tables(), []);
    renderTableMap();
    await waitFor(() => expect(screen.getByTestId("table-map")).toBeTruthy());

    await user.type(screen.getByTestId("floor-search"), "no-such-table");
    expect(screen.getByTestId("floor-empty")).toBeTruthy();
  });

  it("shows floor chips only when there are 2+ floors", async () => {
    stubOutlet(tables(), []);
    renderTableMap();
    await waitFor(() => expect(screen.getByTestId("table-map")).toBeTruthy());
    expect(screen.queryByTestId("floor-filter-menu")).toBeNull();
    await userEvent.click(screen.getByTestId("floor-filter-toggle"));
    expect(screen.queryByTestId("floor-chip-all")).toBeNull();
    cleanup();

    stubOutlet(
      [...tables(), { tableId: "t20", floorId: "f2", floorName: "Terrace", label: "T20", seatCapacity: 2, status: "empty", orderId: null, ownerId: null }],
      [],
    );
    renderTableMap();
    await waitFor(() => expect(screen.getByTestId("table-map")).toBeTruthy());
    await userEvent.click(screen.getByTestId("floor-filter-toggle"));
    expect(screen.getByTestId("floor-chip-all")).toBeTruthy();
    expect(screen.getByTestId("floor-chip-f2")).toBeTruthy();
  });

  it("renders the needs-action strip and selecting an item opens the same quick panel as the tile", async () => {
    const user = userEvent.setup();
    const readyOrder: RawFloorOrder = {
      id: "order-t9",
      tableId: "t9",
      tableLabel: "T9",
      ownerId: "staff-priya",
      status: "sent",
      kitchenState: "ready",
      createdAt: new Date().toISOString(),
      lines: [],
    };
    stubOutlet(tables(), [readyOrder]);
    renderTableMap();
    await waitFor(() => expect(screen.getByTestId("table-map")).toBeTruthy());

    const chip = screen.getByTestId("needs-action-t9");
    expect(chip.textContent).toContain("food ready");

    await user.click(chip);
    await user.click(await screen.findByTestId("quick-panel-takeover"));

    // t9 is owned by staff-priya, not the signed-in staff - same as tapping
    // the tile directly, this goes through the transfer flow, not a silent open.
    expect(push).not.toHaveBeenCalled();
    const dialog = await screen.findByTestId("transfer-ownership-dialog");
    expect(dialog.textContent).toContain("staff-priya");
  });

  it("marks a ready table served from the quick panel and refreshes the floor", async () => {
    const user = userEvent.setup();
    const readyOrder: RawFloorOrder = {
      id: "order-t4",
      tableId: "t4",
      tableLabel: "T4",
      ownerId: CURRENT_STAFF_ID,
      status: "sent",
      kitchenState: "ready",
      createdAt: new Date().toISOString(),
      lines: [],
    };
    const fetchMock = stubOutlet(tables(), [readyOrder], (url) => {
      if (url.endsWith("/pos/api/orders/order-t4/served")) return jsonResponse({ ...readyOrder, kitchenState: "served" });
      throw new Error(`unexpected fetch ${url}`);
    });
    renderTableMap();
    await waitFor(() => expect(screen.getByTestId("table-map")).toBeTruthy());
    expect(screen.getByTestId("table-tile-status-t4").textContent).toBe("Ready to serve");

    await user.click(screen.getByTestId("table-tile-t4"));
    await user.click(await screen.findByTestId("quick-panel-served"));

    await waitFor(() => {
      const servedCall = fetchMock.mock.calls.find(([url]) => (url as string).endsWith("/orders/order-t4/served"));
      expect((servedCall?.[1] as RequestInit | undefined)?.method).toBe("POST");
    });
    expect(push).not.toHaveBeenCalled();
  });
  it("releases an empty open table from the quick panel (#274)", async () => {
    const user = userEvent.setup();
    const emptyOrder: RawFloorOrder = {
      id: "order-t4",
      tableId: "t4",
      tableLabel: "T4",
      ownerId: CURRENT_STAFF_ID,
      status: "open",
      createdAt: new Date().toISOString(),
      lines: [],
    };
    const fetchMock = stubOutlet(tables(), [emptyOrder], (url, init) => {
      if (url.endsWith("/pos/api/orders/order-t4") && init?.method === "DELETE") return new Response(null, { status: 204 });
      throw new Error(`unexpected fetch ${url}`);
    });
    renderTableMap();
    await waitFor(() => expect(screen.getByTestId("table-map")).toBeTruthy());

    await user.click(screen.getByTestId("table-tile-t4"));
    await user.click(await screen.findByTestId("quick-panel-release"));

    await waitFor(() => {
      const call = fetchMock.mock.calls.find(([url, init]) => (url as string).endsWith("/pos/api/orders/order-t4") && (init as RequestInit | undefined)?.method === "DELETE");
      expect(call).toBeTruthy();
    });
    expect(push).not.toHaveBeenCalled();
  });

  it("keeps the filter menu closed until the Filter button opens it, shows an active count, and Clear resets (#276)", async () => {
    const user = userEvent.setup();
    stubOutlet(tables(), []);
    renderTableMap();
    await waitFor(() => expect(screen.getByTestId("table-map")).toBeTruthy());
    expect(screen.queryByTestId("floor-filter-menu")).toBeNull();
    expect(screen.queryByTestId("floor-filter-count")).toBeNull();

    await user.click(screen.getByTestId("floor-filter-toggle"));
    await user.click(screen.getByTestId("floor-filter-mine"));
    expect(screen.getByTestId("floor-filter-count").textContent).toBe("1");

    await user.click(screen.getByTestId("floor-filter-clear"));
    expect(screen.queryByTestId("floor-filter-count")).toBeNull();

    await user.keyboard("{Escape}");
    expect(screen.queryByTestId("floor-filter-menu")).toBeNull();
  });
});
