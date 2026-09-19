// Component tests for the table quick panel (issue #268). Network calls
// (orders/menu) are stubbed against the real wire shapes, same fixtures as
// order-taking-view.test.tsx. live-floor-state.ts is still a stub elsewhere
// in this branch - mocked here so these tests never depend on its bodies.
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { PosMenuView, RawOrder } from "../../orders/[orderId]/order-taking-state";
import type { FloorTile } from "./live-floor-state";
import type { TableMapEntry } from "./table-map-state";
import { TableQuickPanel } from "./table-quick-panel";

vi.mock("./live-floor-state", async (orig) => ({
  ...(await orig<typeof import("./live-floor-state")>()),
  formatElapsed: (m: number) => String(m) + " min",
}));

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

function stubFetch(handler: (url: string) => Response) {
  vi.stubGlobal(
    "fetch",
    vi.fn((url: string) => Promise.resolve(handler(url))),
  );
}

const CURRENT_STAFF_ID = "staff-me";
const ORDER_ID = "order-abc";

const MENU: PosMenuView = {
  currency: "INR",
  categories: [{ id: "cat-1", name: "Mains", sortOrder: 0 }],
  items: [
    { id: "item-naan", categoryId: "cat-1", name: "Butter Naan", shortName: "Naan", available: true, priceMinor: 14000, variants: [], modifierGroups: [] },
  ],
};

function rawOrder(overrides: Partial<RawOrder> = {}): RawOrder {
  return {
    id: ORDER_ID,
    tenantId: "tenant-1",
    outletId: "outlet-1",
    tableId: "t4",
    tableLabel: "T4",
    ownerId: CURRENT_STAFF_ID,
    status: "open",
    tokenNumber: null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    lines: [],
    ...overrides,
  };
}

function table(overrides: Partial<TableMapEntry> = {}): TableMapEntry {
  return { id: "t4", floorId: "f1", floorName: "Ground Floor", label: "T4", seatCapacity: 4, status: "occupied", order: null, ...overrides };
}

function tile(overrides: Partial<FloorTile> = {}): FloorTile {
  return {
    table: table(),
    state: "in_kitchen",
    orderId: ORDER_ID,
    ownerId: CURRENT_STAFF_ID,
    isMine: true,
    openedAt: new Date().toISOString(),
    elapsedMinutes: 12,
    aged: false,
    itemCount: 1,
    totalMinor: 14000,
    ...overrides,
  };
}

function renderPanel(props: Partial<React.ComponentProps<typeof TableQuickPanel>> = {}) {
  const onClose = vi.fn();
  const onStart = vi.fn();
  const onOpen = vi.fn();
  const onTakeOver = vi.fn();
  const onMarkServed = vi.fn();
  const view = render(
    <TableQuickPanel tile={tile()} busy={false} onClose={onClose} onStart={onStart} onOpen={onOpen} onTakeOver={onTakeOver} onMarkServed={onMarkServed} {...props} />,
  );
  return { ...view, onClose, onStart, onOpen, onTakeOver, onMarkServed };
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("TableQuickPanel", () => {
  it("shows Release table only when the caller passes onRelease, and calls it (#274)", async () => {
    stubFetch((url) => (url.includes("/menu") ? jsonResponse(MENU) : jsonResponse(rawOrder())));
    const onRelease = vi.fn();
    const first = renderPanel({ tile: tile({ state: "open", itemCount: 0, totalMinor: 0 }), onRelease });
    await userEvent.click(screen.getByTestId("quick-panel-release"));
    expect(onRelease).toHaveBeenCalledTimes(1);
    first.unmount();

    renderPanel({ tile: tile({ state: "open", itemCount: 0, totalMinor: 0 }) });
    expect(screen.queryByTestId("quick-panel-release")).toBeNull();
  });

  it("renders order lines and the running total", async () => {
    stubFetch((url) =>
      url.includes("/menu")
        ? jsonResponse(MENU)
        : jsonResponse(
            rawOrder({
              lines: [
                {
                  id: "line-1",
                  orderId: ORDER_ID,
                  itemId: "item-naan",
                  variantId: null,
                  quantity: 2,
                  unitPriceMinor: 14000,
                  seatNumber: null,
                  addedByStaffId: CURRENT_STAFF_ID,
                  createdAt: new Date().toISOString(),
                  modifiers: [],
                },
              ],
            }),
          ),
    );
    renderPanel();
    await waitFor(() => expect(screen.getByTestId("quick-panel-lines")).toBeTruthy());
    expect(screen.getByText("2 x Butter Naan")).toBeTruthy();
    expect(screen.getByTestId("quick-panel-total").textContent).toContain("₹280");
    expect(screen.getByTestId("quick-panel-title").textContent).toBe("Table T4");
    expect(screen.getByText("12 min")).toBeTruthy();
  });

  it('shows "No items yet" for an order with no lines', async () => {
    stubFetch((url) => (url.includes("/menu") ? jsonResponse(MENU) : jsonResponse(rawOrder())));
    renderPanel();
    await waitFor(() => expect(screen.getByTestId("quick-panel-empty")).toBeTruthy());
    expect(screen.getByText("No items yet")).toBeTruthy();
  });

  it("shows the empty-table text and Start order for an available tile", () => {
    renderPanel({ tile: tile({ state: "available", orderId: null, ownerId: null, isMine: false, elapsedMinutes: null }) });
    expect(screen.getByText("Empty table - 4 seats")).toBeTruthy();
    expect(screen.getByTestId("quick-panel-start")).toBeTruthy();
    expect(screen.queryByTestId("quick-panel-open")).toBeNull();
  });

  it("shows Open order for my own order", async () => {
    stubFetch((url) => (url.includes("/menu") ? jsonResponse(MENU) : jsonResponse(rawOrder())));
    renderPanel({ tile: tile({ isMine: true }) });
    await waitFor(() => expect(screen.getByTestId("quick-panel-open")).toBeTruthy());
  });

  it("shows Take over for someone else's order", async () => {
    stubFetch((url) => (url.includes("/menu") ? jsonResponse(MENU) : jsonResponse(rawOrder({ ownerId: "staff-priya" }))));
    renderPanel({ tile: tile({ isMine: false, ownerId: "staff-priya" }) });
    await waitFor(() => expect(screen.getByTestId("quick-panel-takeover")).toBeTruthy());
  });

  it("shows Take over for an unclaimed guest QR order", async () => {
    stubFetch((url) => (url.includes("/menu") ? jsonResponse(MENU) : jsonResponse(rawOrder())));
    renderPanel({ tile: tile({ state: "unclaimed", isMine: false, ownerId: null }) });
    await waitFor(() => expect(screen.getByTestId("quick-panel-takeover")).toBeTruthy());
  });

  it("shows Mark served first, with Open order as secondary, only when ready and the prop is provided", async () => {
    stubFetch((url) => (url.includes("/menu") ? jsonResponse(MENU) : jsonResponse(rawOrder())));
    renderPanel({ tile: tile({ state: "ready", isMine: true }) });
    await waitFor(() => expect(screen.getByTestId("quick-panel-served")).toBeTruthy());
    expect(screen.getByTestId("quick-panel-open")).toBeTruthy();
  });

  it("omits Mark served when onMarkServed isn't provided even if ready", async () => {
    stubFetch((url) => (url.includes("/menu") ? jsonResponse(MENU) : jsonResponse(rawOrder())));
    renderPanel({ tile: tile({ state: "ready", isMine: true }), onMarkServed: undefined });
    await waitFor(() => expect(screen.getByTestId("quick-panel-open")).toBeTruthy());
    expect(screen.queryByTestId("quick-panel-served")).toBeNull();
  });

  it("disables the footer actions while busy", () => {
    renderPanel({ tile: tile({ state: "available", orderId: null, isMine: false }), busy: true });
    expect(screen.getByTestId("quick-panel-start").hasAttribute("disabled")).toBe(true);
  });

  it("calls onClose on Escape and on the close button", async () => {
    const user = userEvent.setup();
    const { onClose } = renderPanel({ tile: tile({ state: "available", orderId: null, isMine: false }) });
    await user.click(screen.getByTestId("quick-panel-close"));
    expect(onClose).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it("calls onClose from the backdrop", async () => {
    const user = userEvent.setup();
    const { onClose } = renderPanel({ tile: tile({ state: "available", orderId: null, isMine: false }) });
    await user.click(screen.getByTestId("quick-panel-backdrop"));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("shows a retryable error panel when the order fails to load, and retry re-fetches", async () => {
    let attempts = 0;
    stubFetch((url) => {
      if (url.includes("/menu")) return jsonResponse(MENU);
      attempts += 1;
      return attempts === 1 ? jsonResponse({ error: { message: "down" } }, 500) : jsonResponse(rawOrder());
    });
    const user = userEvent.setup();
    renderPanel();
    await waitFor(() => expect(screen.getByTestId("quick-panel-order-error")).toBeTruthy());
    await user.click(screen.getByTestId("quick-panel-order-error-retry"));
    await waitFor(() => expect(screen.getByTestId("quick-panel-empty")).toBeTruthy());
  });

  it("shows a retryable error panel when the menu fails to load", async () => {
    stubFetch((url) => (url.includes("/menu") ? jsonResponse({ error: { message: "down" } }, 500) : jsonResponse(rawOrder())));
    renderPanel();
    await waitFor(() => expect(screen.getByTestId("quick-panel-menu-error")).toBeTruthy());
  });
});
