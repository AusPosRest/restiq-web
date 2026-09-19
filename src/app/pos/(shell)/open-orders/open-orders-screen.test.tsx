import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { OpenOrdersScreen } from "./open-orders-screen";
import type { RawOpenOrder } from "./open-orders-state";

const push = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push }),
}));

const CURRENT_STAFF_ID = "staff-me";

/** A fixture shaped exactly like the real backend's `GET /pos/v1/outlets/:outletId/orders` array entries. */
function order(overrides: Partial<RawOpenOrder> = {}): RawOpenOrder {
  return {
    id: "order-1",
    tableId: "table-4",
    tableLabel: "T4",
    ownerId: CURRENT_STAFF_ID,
    ownerName: "Me",
    status: "open",
    createdAt: new Date().toISOString(),
    lines: [],
    ...overrides,
  };
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

function stubFetch(handler: (url: string, init?: RequestInit) => Response) {
  const fetchMock = vi.fn((url: string, init?: RequestInit) => Promise.resolve(handler(url, init)));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  push.mockClear();
});

describe("OpenOrdersScreen", () => {
  it("shows a loading skeleton before the list lands", async () => {
    stubFetch(() => jsonResponse([]));
    render(<OpenOrdersScreen outletId="outlet-1" currentStaffId={CURRENT_STAFF_ID} />);
    expect(screen.getByTestId("open-orders-loading")).toBeTruthy();
    await waitFor(() => expect(screen.getByTestId("open-orders")).toBeTruthy());
  });

  it("shows a retryable error panel when the load fails", async () => {
    stubFetch(() => jsonResponse({ error: { message: "down" } }, 500));
    render(<OpenOrdersScreen outletId="outlet-1" currentStaffId={CURRENT_STAFF_ID} />);
    await waitFor(() => expect(screen.getByTestId("open-orders-error")).toBeTruthy());
  });

  it("shows the empty state when there are no open orders at all", async () => {
    stubFetch(() => jsonResponse([]));
    render(<OpenOrdersScreen outletId="outlet-1" currentStaffId={CURRENT_STAFF_ID} />);
    await waitFor(() => expect(screen.getByTestId("open-orders-empty")).toBeTruthy());
  });

  it("does not crash on the real bare-array payload, no { orders } wrapper (regression for #60)", async () => {
    stubFetch(() => jsonResponse([order({ id: "order-1" })]));
    render(<OpenOrdersScreen outletId="outlet-1" currentStaffId={CURRENT_STAFF_ID} />);
    await waitFor(() => expect(screen.getByTestId("open-orders")).toBeTruthy());
    expect(screen.getByTestId("open-order-order-1")).toBeTruthy();
  });

  it("shows a tab per origin, All selected by default, with counts", async () => {
    const orders = [
      order({ id: "dine", tableId: "table-4", tableLabel: "T4" }),
      order({ id: "counter", tableId: null, source: undefined, tokenNumber: 3, ownerId: null, ownerName: null }),
      order({ id: "qr", tableId: "table-9", tableLabel: "T9", source: "qr", ownerId: null, ownerName: null }),
      order({ id: "kiosk", tableId: null, source: "kiosk", tokenNumber: 7, ownerId: null, ownerName: null }),
    ];
    stubFetch(() => jsonResponse(orders));
    render(<OpenOrdersScreen outletId="outlet-1" currentStaffId={CURRENT_STAFF_ID} />);
    await waitFor(() => expect(screen.getByTestId("open-orders")).toBeTruthy());

    expect(screen.getByTestId("orders-tab-all").getAttribute("aria-selected")).toBe("true");
    expect(screen.getByTestId("orders-tab-all").textContent).toContain("4");
    expect(screen.getByTestId("orders-tab-dine_in").textContent).toContain("1");
    expect(screen.getByTestId("orders-tab-counter").textContent).toContain("1");
    expect(screen.getByTestId("orders-tab-qr").textContent).toContain("1");
    expect(screen.getByTestId("orders-tab-kiosk").textContent).toContain("1");
    expect(screen.getByTestId("orders-tab-desc").textContent).toContain("origin badge");

    // All tab shows the origin badge column.
    expect(screen.getByTestId("open-order-origin-dine")).toBeTruthy();
  });

  it("switching tabs filters the rows and swaps the columns (no origin badge outside All)", async () => {
    const user = userEvent.setup();
    const orders = [order({ id: "dine", tableId: "table-4", tableLabel: "T4" }), order({ id: "counter", tableId: null, tokenNumber: 3 })];
    stubFetch(() => jsonResponse(orders));
    render(<OpenOrdersScreen outletId="outlet-1" currentStaffId={CURRENT_STAFF_ID} />);
    await waitFor(() => expect(screen.getByTestId("open-orders")).toBeTruthy());

    await user.click(screen.getByTestId("orders-tab-dine_in"));
    expect(screen.getByTestId("orders-tab-dine_in").getAttribute("aria-selected")).toBe("true");
    expect(screen.getByTestId("open-order-dine")).toBeTruthy();
    expect(screen.queryByTestId("open-order-counter")).toBeNull();
    expect(screen.queryByTestId("open-order-origin-dine")).toBeNull();
    expect(screen.getByTestId("orders-tab-desc").textContent).toContain("Staff-opened");
  });

  it("QR tab shows guest names and Unclaimed for a guest order nobody's taken over", async () => {
    const orders = [
      order({
        id: "qr-1",
        tableId: "table-9",
        tableLabel: "T9",
        source: "qr",
        ownerId: null,
        ownerName: null,
        lines: [{ quantity: 1, unitPriceMinor: 100, modifiers: [], guestName: "Amy" }],
      }),
    ];
    stubFetch(() => jsonResponse(orders));
    render(<OpenOrdersScreen outletId="outlet-1" currentStaffId={CURRENT_STAFF_ID} />);
    await waitFor(() => expect(screen.getByTestId("open-orders")).toBeTruthy());

    await userEvent.setup().click(screen.getByTestId("orders-tab-qr"));
    const row = screen.getByTestId("open-order-qr-1");
    expect(row.textContent).toContain("Amy");
    expect(row.textContent).toContain("Unclaimed");
  });

  it("kiosk rows have no take-over or resume action", async () => {
    const user = userEvent.setup();
    stubFetch(() => jsonResponse([order({ id: "kiosk-1", tableId: null, source: "kiosk", tokenNumber: 7, ownerId: null, ownerName: null })]));
    render(<OpenOrdersScreen outletId="outlet-1" currentStaffId={CURRENT_STAFF_ID} />);
    await waitFor(() => expect(screen.getByTestId("open-orders")).toBeTruthy());

    await user.click(screen.getByTestId("orders-tab-kiosk"));
    const row = screen.getByTestId("open-order-kiosk-1");
    expect(row.textContent).toContain("7");
    expect(screen.queryByTestId("open-order-take-over-kiosk-1")).toBeNull();
    expect(screen.queryByTestId("open-order-resume-kiosk-1")).toBeNull();
  });

  it("kiosk rows have no action on the All tab either", async () => {
    stubFetch(() => jsonResponse([order({ id: "kiosk-2", tableId: null, source: "kiosk", tokenNumber: 8, ownerId: null, ownerName: null })]));
    render(<OpenOrdersScreen outletId="outlet-1" currentStaffId={CURRENT_STAFF_ID} />);
    await waitFor(() => expect(screen.getByTestId("open-orders")).toBeTruthy());

    expect(screen.getByTestId("open-order-origin-kiosk-2").textContent).toBe("Kiosk");
    expect(screen.queryByTestId("open-order-take-over-kiosk-2")).toBeNull();
    expect(screen.queryByTestId("open-order-resume-kiosk-2")).toBeNull();
  });

  it("kitchen state shows when the backend provides it, and - for tables where it isn't shown yet", async () => {
    stubFetch(() => jsonResponse([order({ id: "order-1", kitchenState: "ready" }), order({ id: "order-2", tableId: null })]));
    render(<OpenOrdersScreen outletId="outlet-1" currentStaffId={CURRENT_STAFF_ID} />);
    await waitFor(() => expect(screen.getByTestId("open-orders")).toBeTruthy());

    expect(screen.getByTestId("open-order-order-1").textContent).toContain("Ready");
    expect(screen.getByTestId("open-order-order-2").textContent).toContain("-");
  });

  it("taking over an unclaimed order transfers straight away, no dialog", async () => {
    const user = userEvent.setup();
    stubFetch((url) => {
      if (url.endsWith("/pos/api/outlets/outlet-1/orders")) {
        return jsonResponse([order({ id: "qr-1", tableId: "table-9", source: "qr", ownerId: null, ownerName: null })]);
      }
      if (url.endsWith("/pos/api/orders/qr-1/transfer")) return jsonResponse({});
      throw new Error(`unexpected fetch ${url}`);
    });
    render(<OpenOrdersScreen outletId="outlet-1" currentStaffId={CURRENT_STAFF_ID} />);
    await waitFor(() => expect(screen.getByTestId("open-orders")).toBeTruthy());

    await user.click(screen.getByTestId("open-order-take-over-qr-1"));

    expect(screen.queryByTestId("transfer-ownership-dialog")).toBeNull();
    await waitFor(() => expect(push).toHaveBeenCalledWith("/pos/orders/qr-1"));
  });

  it("shows Resume, not a transfer action, for the signed-in staff's own orders", async () => {
    stubFetch(() => jsonResponse([order({ id: "order-1", ownerId: CURRENT_STAFF_ID })]));
    render(<OpenOrdersScreen outletId="outlet-1" currentStaffId={CURRENT_STAFF_ID} />);
    await waitFor(() => expect(screen.getByTestId("open-orders")).toBeTruthy());

    expect(screen.getByTestId("open-order-resume-order-1")).toBeTruthy();
    expect(screen.queryByTestId("open-order-take-over-order-1")).toBeNull();
  });

  it("taking over someone else's owned order goes through the reused transfer-ownership dialog, never a silent switch", async () => {
    const user = userEvent.setup();
    stubFetch((url) => {
      if (url.endsWith("/pos/api/outlets/outlet-1/orders")) {
        return jsonResponse([order({ id: "order-1", ownerId: "staff-priya", ownerName: "Priya" })]);
      }
      if (url.endsWith("/pos/api/orders/order-1/transfer")) return jsonResponse({});
      throw new Error(`unexpected fetch ${url}`);
    });
    render(<OpenOrdersScreen outletId="outlet-1" currentStaffId={CURRENT_STAFF_ID} />);
    await waitFor(() => expect(screen.getByTestId("open-orders")).toBeTruthy());

    await user.click(screen.getByTestId("open-order-take-over-order-1"));
    const dialog = await screen.findByTestId("transfer-ownership-dialog");
    expect(dialog.textContent).toContain("Priya");
    expect(push).not.toHaveBeenCalled();

    await user.click(screen.getByTestId("transfer-confirm"));

    await waitFor(() => expect(screen.queryByTestId("transfer-ownership-dialog")).toBeNull());
    expect(push).toHaveBeenCalledWith("/pos/orders/order-1");
  });

  it("cancelling the transfer dialog leaves the order untouched", async () => {
    const user = userEvent.setup();
    const fetchMock = stubFetch(() => jsonResponse([order({ id: "order-1", ownerId: "staff-priya", ownerName: "Priya" })]));
    render(<OpenOrdersScreen outletId="outlet-1" currentStaffId={CURRENT_STAFF_ID} />);
    await waitFor(() => expect(screen.getByTestId("open-orders")).toBeTruthy());

    await user.click(screen.getByTestId("open-order-take-over-order-1"));
    await screen.findByTestId("transfer-ownership-dialog");
    await user.click(screen.getByTestId("transfer-cancel"));

    expect(screen.queryByTestId("transfer-ownership-dialog")).toBeNull();
    expect(push).not.toHaveBeenCalled();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("hides empty orders open 24h+ by default and reveals them with the toggle", async () => {
    const user = userEvent.setup();
    const stale = new Date(Date.now() - 25 * 60 * 60000).toISOString();
    stubFetch(() => jsonResponse([order({ id: "fresh" }), order({ id: "stale", lines: [], createdAt: stale })]));
    render(<OpenOrdersScreen outletId="outlet-1" currentStaffId={CURRENT_STAFF_ID} />);
    await waitFor(() => expect(screen.getByTestId("open-orders")).toBeTruthy());

    expect(screen.getByTestId("open-order-fresh")).toBeTruthy();
    expect(screen.queryByTestId("open-order-stale")).toBeNull();
    expect(screen.getByTestId("open-orders-abandoned").textContent).toContain("1 empty order");

    await user.click(screen.getByTestId("open-orders-show-abandoned"));
    expect(screen.getByTestId("open-order-stale")).toBeTruthy();
  });

  it("shows the tab-specific empty state when a tab has no orders", async () => {
    const user = userEvent.setup();
    stubFetch(() => jsonResponse([order({ id: "dine" })]));
    render(<OpenOrdersScreen outletId="outlet-1" currentStaffId={CURRENT_STAFF_ID} />);
    await waitFor(() => expect(screen.getByTestId("open-orders")).toBeTruthy());

    await user.click(screen.getByTestId("orders-tab-kiosk"));
    expect(screen.getByTestId("open-orders-tab-empty").textContent).toContain("No Kiosk orders open");
  });

  it("shows a true zero item count/total for an order with no lines yet, without crashing", async () => {
    stubFetch(() => jsonResponse([order({ id: "order-1", lines: [] })]));
    render(<OpenOrdersScreen outletId="outlet-1" currentStaffId={CURRENT_STAFF_ID} />);
    await waitFor(() => expect(screen.getByTestId("open-orders")).toBeTruthy());

    const row = screen.getByTestId("open-order-order-1");
    expect(row.textContent).toContain("0");
    expect(screen.getByTestId("open-orders-summary").textContent).toBe("1 open order · ₹0.00 in progress");
  });

  it("sums the footer total from every order's lines for the selected tab", async () => {
    const orders = [
      order({ id: "order-1", lines: [{ quantity: 1, unitPriceMinor: 100000, modifiers: [] }] }),
      order({ id: "order-2", lines: [{ quantity: 1, unitPriceMinor: 50000, modifiers: [] }] }),
    ];
    stubFetch(() => jsonResponse(orders));
    render(<OpenOrdersScreen outletId="outlet-1" currentStaffId={CURRENT_STAFF_ID} />);
    await waitFor(() => expect(screen.getByTestId("open-orders")).toBeTruthy());

    expect(screen.getByTestId("open-orders-summary").textContent).toBe("2 open orders · ₹1500.00 in progress");
  });
});
