// Component tests for the real P7 QSR Counter screen (CAP-6, story 7),
// reconciled (restiq-web#98) against the real, merged restiq-backend
// `outlets/:outletId/counter-orders` and `src/pos/bills/*` contracts. These
// tests focus on the composition (one continuous flow, the token number,
// reused components behaving as before) rather than re-testing modifier-
// sheet/tender-keypad/bill-summary internals already covered by story 4/8's
// own suites.
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CounterView } from "./counter-view";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }), usePathname: () => "/pos/counter", useSearchParams: () => new URLSearchParams() }));
import type { BillView } from "../orders/[orderId]/settle/bill-state";
import type { PaymentIntentView } from "@/lib/payment-intent";
import type { PosMenuView, RawOrder } from "../orders/[orderId]/order-taking-state";

const OUTLET_ID = "outlet-1";
const CURRENT_STAFF_ID = "staff-priya";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

const MENU: PosMenuView = {
  currency: "INR",
  categories: [{ id: "cat-starters", name: "Starters", sortOrder: 0 }],
  items: [
    {
      id: "item-naan",
      categoryId: "cat-starters",
      name: "Butter Naan",
      shortName: "Butter Naan",
      available: true,
      priceMinor: 6000,
      variants: [],
      modifierGroups: [],
    },
  ],
};

function counterOrder(overrides: Partial<RawOrder> = {}): RawOrder {
  return {
    id: "order-47",
    tenantId: "tenant-1",
    outletId: OUTLET_ID,
    tableId: null,
    tableLabel: null,
    ownerId: "staff-priya",
    status: "open",
    tokenNumber: 47,
    createdAt: "2026-08-25T09:00:00.000Z",
    updatedAt: "2026-08-25T09:00:00.000Z",
    lines: [],
    ...overrides,
  };
}

function bill(orderId: string, overrides: Partial<BillView> = {}): BillView {
  return {
    id: `bill-${orderId}`,
    orderId,
    billNumber: null,
    status: "open",
    subtotalMinor: 0,
    taxMinor: 0,
    discountMinor: null,
    discountReason: null,
    totalMinor: 0,
    createdAt: "2026-08-25T09:00:00.000Z",
    finalizedAt: null,
    tenders: [],
    ...overrides,
  };
}

function stubFetch(handlers: Partial<Record<string, (init?: RequestInit) => Response | Promise<Response>>>) {
  const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? "GET";
    const key = `${method} ${url.replace(/^.*\/pos\/api\//, "")}`;
    if (handlers[key]) return Promise.resolve(handlers[key]!(init));
    if (key.startsWith("GET shifts/current")) return Promise.resolve(jsonResponse({ id: "shift-1" }));
    return Promise.resolve(jsonResponse({ error: { code: "not_found", message: `unhandled ${key}` } }, 404));
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

/** restiq-web#361: did the screen itself send the order to the kitchen? */
function sentToKitchen(fetchMock: ReturnType<typeof stubFetch>): boolean {
  return fetchMock.mock.calls.some(([input, init]) => init?.method === "PATCH" && String(input).endsWith("/status"));
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  sessionStorage.clear();
});

const NAAN_LINE = {
  id: "line-1",
  orderId: "order-47",
  itemId: "item-naan",
  variantId: null,
  quantity: 1,
  unitPriceMinor: 6000,
  seatNumber: null,
  addedByStaffId: "staff-priya",
  createdAt: "2026-08-25T09:01:00.000Z",
  modifiers: [],
};

/** A reload of a tab that was ringing up order-47 (restiq-web#343). */
function resumeOrder47() {
  sessionStorage.setItem(`pos:counter-order:${CURRENT_STAFF_ID}`, "order-47");
}

describe("CounterView - no shift open (restiq-web#341)", () => {
  it("asks the cashier to open a shift before taking cash", async () => {
    resumeOrder47();
    stubFetch({
      "GET menu": () => jsonResponse(MENU),
      "GET orders/order-47": () => jsonResponse(counterOrder({ lines: [NAAN_LINE] })),
      "POST orders/order-47/bill": () => jsonResponse(bill("order-47", { subtotalMinor: 6000, totalMinor: 6300 }), 201),
      [`GET shifts/current?outletId=${OUTLET_ID}`]: () => jsonResponse({ error: { code: "not_found", message: "No open shift for this outlet" } }, 404),
    });
    render(<CounterView outletId={OUTLET_ID} currentStaffId={CURRENT_STAFF_ID} currentStaffName="Priya" />);

    await userEvent.click(await screen.findByTestId("tender-method-cash"));
    await screen.findByTestId("tender-shift-required");
    expect(screen.getByTestId("tender-open-shift").getAttribute("href")).toBe("/pos/shift?returnTo=%2Fpos%2Fcounter");
    expect(screen.getByTestId("tender-fill-remaining")).toHaveProperty("disabled", true);
  });
});

describe("CounterView - starting a counter order (restiq-web#343)", () => {
  it("creates nothing on open - no order, no token - and shows the cashier's name (PE-16, PE-19)", async () => {
    const fetchMock = stubFetch({ "GET menu": () => jsonResponse(MENU) });
    render(<CounterView outletId={OUTLET_ID} currentStaffId={CURRENT_STAFF_ID} currentStaffName="Priya" />);

    await screen.findByTestId("counter-view");
    expect(screen.getByTestId("counter-new-order").textContent).toBe("New order");
    expect(screen.getByTestId("counter-cashier").textContent).toContain("Priya");
    expect(screen.getByTestId("counter-payments-link").getAttribute("href")).toBe("/pos/payments");
    expect(screen.getByTestId("counter-empty-cart")).toBeTruthy();
    expect(fetchMock.mock.calls.some(([url, init]) => String(url).includes("counter-orders") && init?.method === "POST")).toBe(false);
  });

  it("creates the order and its token on the first item, and remembers it for a reload", async () => {
    const user = userEvent.setup();
    stubFetch({
      "GET menu": () => jsonResponse(MENU),
      [`POST outlets/${OUTLET_ID}/counter-orders`]: () => jsonResponse(counterOrder(), 201),
      "POST orders/order-47/lines": (init) => {
        expect(JSON.parse(String(init?.body))).toMatchObject({ itemId: "item-naan", quantity: 1 });
        return jsonResponse(counterOrder({ lines: [NAAN_LINE] }), 201);
      },
      "POST orders/order-47/bill": () => jsonResponse(bill("order-47", { subtotalMinor: 6000, taxMinor: 300, totalMinor: 6300 }), 201),
    });
    render(<CounterView outletId={OUTLET_ID} currentStaffId={CURRENT_STAFF_ID} currentStaffName="Priya" />);
    await screen.findByTestId("counter-view");

    await user.click(screen.getByTestId("item-tile-item-naan"));
    await waitFor(() => expect(screen.getByTestId("bill-line-line-1")).toBeTruthy());
    expect(screen.getByTestId("token-badge-number").textContent).toBe("#47");
    expect(sessionStorage.getItem(`pos:counter-order:${CURRENT_STAFF_ID}`)).toBe("order-47");
  });

  it("resumes the order in progress after a reload instead of starting a new one (CU-13)", async () => {
    resumeOrder47();
    stubFetch({
      "GET menu": () => jsonResponse(MENU),
      "GET orders/order-47": () => jsonResponse(counterOrder({ lines: [NAAN_LINE] })),
      "POST orders/order-47/bill": () => jsonResponse(bill("order-47", { subtotalMinor: 6000, taxMinor: 300, totalMinor: 6300 })),
    });
    render(<CounterView outletId={OUTLET_ID} currentStaffId={CURRENT_STAFF_ID} currentStaffName="Priya" />);

    await waitFor(() => expect(screen.getByTestId("bill-line-line-1")).toBeTruthy());
    expect(screen.getByTestId("token-badge-number").textContent).toBe("#47");
  });

  it("does not resume a paid order, or someone else's", async () => {
    resumeOrder47();
    stubFetch({
      "GET menu": () => jsonResponse(MENU),
      "GET orders/order-47": () => jsonResponse(counterOrder({ status: "closed", lines: [NAAN_LINE] })),
    });
    render(<CounterView outletId={OUTLET_ID} currentStaffId={CURRENT_STAFF_ID} currentStaffName="Priya" />);

    await screen.findByTestId("counter-new-order");
    expect(sessionStorage.getItem(`pos:counter-order:${CURRENT_STAFF_ID}`)).toBeNull();
  });

  it("discards an order that was emptied again, back to a fresh screen (PE-16)", async () => {
    const user = userEvent.setup();
    resumeOrder47();
    let discarded = false;
    stubFetch({
      "GET menu": () => jsonResponse(MENU),
      "GET orders/order-47": () => jsonResponse(counterOrder()),
      "POST orders/order-47/bill": () => jsonResponse(bill("order-47")),
      "DELETE orders/order-47": () => {
        discarded = true;
        return new Response(null, { status: 204 });
      },
    });
    render(<CounterView outletId={OUTLET_ID} currentStaffId={CURRENT_STAFF_ID} currentStaffName="Priya" />);

    await user.click(await screen.findByTestId("counter-discard-order"));
    await screen.findByTestId("counter-new-order");
    expect(discarded).toBe(true);
    expect(sessionStorage.getItem(`pos:counter-order:${CURRENT_STAFF_ID}`)).toBeNull();
  });

  it("shows the error and keeps the screen if the order can't be started", async () => {
    const user = userEvent.setup();
    stubFetch({
      "GET menu": () => jsonResponse(MENU),
      [`POST outlets/${OUTLET_ID}/counter-orders`]: () => jsonResponse({ error: { message: "The till is offline" } }, 500),
    });
    render(<CounterView outletId={OUTLET_ID} currentStaffId={CURRENT_STAFF_ID} currentStaffName="Priya" />);
    await screen.findByTestId("counter-view");
    await user.click(screen.getByTestId("item-tile-item-naan"));
    await waitFor(() => expect(screen.getByTestId("counter-action-error").textContent).toContain("The till is offline"));
    expect(screen.getByTestId("item-grid")).toBeTruthy();
  });
});

describe("CounterView - ring up and settle in one continuous flow", () => {
  it("rings up an item, takes the exact cash, closes the bill by itself and starts the next order - all on /pos/counter", async () => {
    const user = userEvent.setup();
    let currentBill = bill("order-47");

    const fetchMock = stubFetch({
      "GET menu": () => jsonResponse(MENU),
      [`POST outlets/${OUTLET_ID}/counter-orders`]: () => jsonResponse(counterOrder(), 201),
      "POST orders/order-47/bill": () => jsonResponse(currentBill, 201),
      "POST orders/order-47/lines": () => {
        currentBill = { ...currentBill, subtotalMinor: 6000, taxMinor: 300, totalMinor: 6300 };
        return jsonResponse(
          counterOrder({
            lines: [
              {
                id: "line-1",
                orderId: "order-47",
                itemId: "item-naan",
                variantId: null,
                quantity: 1,
                unitPriceMinor: 6000,
                seatNumber: null,
                addedByStaffId: "staff-priya",
                createdAt: "2026-08-25T09:01:00.000Z",
                modifiers: [],
              },
            ],
          }),
        );
      },
      "POST bills/bill-order-47/finalize": (init) => {
        const body = JSON.parse(String(init?.body)) as { tenders: { method: string; amountMinor: number }[] };
        currentBill = {
          ...currentBill,
          status: "finalized",
          finalizedAt: "2026-08-25T09:05:00.000Z",
          tenders: body.tenders.map((t, i) => ({ id: `t${i}`, method: t.method as "cash" | "upi_manual", amountMinor: t.amountMinor, createdAt: "2026-08-25T09:05:00.000Z" })),
        };
        return jsonResponse(currentBill);
      },
    });

    render(<CounterView outletId={OUTLET_ID} currentStaffId={CURRENT_STAFF_ID} currentStaffName="Priya" />);
    await screen.findByTestId("counter-view");

    // Ring up: no-modifier item adds straight to the order, same behavior as
    // story 4's order-taking screen.
    await user.click(screen.getByTestId("item-tile-item-naan"));
    await waitFor(() => expect(screen.getByTestId("bill-line-line-1")).toBeTruthy());
    expect(screen.getByTestId("bill-grand-total").textContent).toBe("₹63.00");
    // Regression: addOrderLine must pass the loaded menu through, or the
    // line falls back to the raw itemId instead of a resolved name.
    expect(screen.getByTestId("bill-line-line-1").textContent).toContain("Butter Naan");
    expect(screen.getByTestId("bill-line-line-1").textContent).not.toContain("item-naan");

    // Print bill (issues #160, #224): in the pay column while the bill is still
    // open; a button that sends to the printer, not a link to the invoice page.
    const printBill = screen.getByTestId("print-bill");
    expect(printBill.textContent).toBe("Print bill");
    expect(printBill.getAttribute("href")).toBeNull();

    // Pay right here, no navigation to a /settle route. restiq-web#469: no
    // method preselected, and the exact-cash tap closes the bill by itself.
    expect(screen.queryByTestId("tender-fill-remaining")).toBeNull();
    await user.click(screen.getByTestId("tender-method-cash"));
    expect(screen.getByTestId("tender-fill-remaining").textContent).toBe("Take ₹63.00 cash");
    await user.click(screen.getByTestId("tender-fill-remaining"));

    const paid = await screen.findByTestId("counter-settled-panel");
    expect(paid.textContent).toContain("Paid");
    expect(screen.getByTestId("paid-total").textContent).toBe("₹63.00");
    expect(fetchMock.mock.calls.filter(([input]) => String(input).endsWith("/bills/bill-order-47/finalize"))).toHaveLength(1);
    // restiq-web#377: the cash goes up with what was handed over.
    const finalizeCall = fetchMock.mock.calls.find(([input]) => String(input).endsWith("/bills/bill-order-47/finalize"));
    expect(JSON.parse(String(finalizeCall![1]?.body)).tenders).toEqual([{ method: "cash", amountMinor: 6300, tenderedMinor: 6300 }]);
    // restiq-web#361: the web never sends to the kitchen itself on closing the bill - a
    // successful finalize fires the ticket server-side.
    expect(sentToKitchen(fetchMock)).toBe(false);
    expect(screen.getByTestId("token-badge-number").textContent).toBe("#47");
    // No mutation UI survives finalization, same AD-14 discipline as bill-settle-view.
    expect(screen.queryByTestId("tender-keypad")).toBeNull();
    expect(screen.queryByTestId("item-grid")).toBeNull();
    expect(screen.getByTestId("print-invoice-link").getAttribute("href")).toBe("/pos/bills/invoice?billId=bill-order-47");
    expect(screen.getByTestId("print-invoice-link").textContent).toBe("Print receipt");

    // Paid -> Start next order: a fresh, empty counter (restiq-web#469).
    await user.click(screen.getByTestId("counter-start-next-order"));
    await screen.findByTestId("counter-new-order");
    expect(screen.getByTestId("counter-empty-cart")).toBeTruthy();
  });

  it("does not send to the kitchen when the automatic close fails; shows the error, Close bill and keeps the cart (restiq-web#361, #469)", async () => {
    const user = userEvent.setup();
    resumeOrder47();
    const fetchMock = stubFetch({
      "GET menu": () => jsonResponse(MENU),
      "GET orders/order-47": () => jsonResponse(counterOrder({ lines: [NAAN_LINE] })),
      "POST orders/order-47/bill": () => jsonResponse(bill("order-47", { subtotalMinor: 6000, taxMinor: 300, totalMinor: 6300 }), 201),
      "POST bills/bill-order-47/finalize": () =>
        jsonResponse({ error: { code: "shift_not_open", message: "Open a shift with your starting cash float before taking cash" } }, 409),
    });
    render(<CounterView outletId={OUTLET_ID} currentStaffId={CURRENT_STAFF_ID} currentStaffName="Priya" />);

    await user.click(await screen.findByTestId("tender-method-cash"));
    await user.click(screen.getByTestId("tender-fill-remaining"));

    const error = await screen.findByTestId("finalize-error");
    expect(error.textContent).toContain("Open a shift");
    expect(screen.getByTestId("finalize-bill").textContent).toBe("Close bill");
    expect(fetchMock.mock.calls.filter(([input]) => String(input).endsWith("/finalize"))).toHaveLength(1);
    expect(fetchMock.mock.calls.some(([input]) => String(input).endsWith("/finalize"))).toBe(true);
    expect(sentToKitchen(fetchMock)).toBe(false);
    // The cart survives so the cashier can fix the problem and charge again.
    expect(screen.queryByTestId("counter-settled-panel")).toBeNull();
    expect(screen.getByTestId("bill-line-line-1").textContent).toContain("Butter Naan");
    expect(sessionStorage.getItem(`pos:counter-order:${CURRENT_STAFF_ID}`)).toBe("order-47");
  });

  it("keeps the counter on screen while the bill refreshes after a tap, no loading flash (#269)", async () => {
    const user = userEvent.setup();
    resumeOrder47();
    let billRequests = 0;
    stubFetch({
      "GET menu": () => jsonResponse(MENU),
      [`POST outlets/${OUTLET_ID}/counter-orders`]: () => jsonResponse(counterOrder(), 201),
      "GET orders/order-47": () => jsonResponse(counterOrder()),
      // First read (the resumed order) resolves; the refresh after the tap never
      // does, so any loading shell it triggers would stay on screen.
      "POST orders/order-47/bill": () => (++billRequests === 1 ? jsonResponse(bill("order-47"), 201) : (new Promise(() => {}) as unknown as Response)),
      "POST orders/order-47/lines": () =>
        jsonResponse(
          counterOrder({
            lines: [
              {
                id: "line-1",
                orderId: "order-47",
                itemId: "item-naan",
                variantId: null,
                quantity: 1,
                unitPriceMinor: 6000,
                seatNumber: null,
                addedByStaffId: "staff-priya",
                createdAt: "2026-08-25T09:01:00.000Z",
                modifiers: [],
              },
            ],
          }),
        ),
    });

    render(<CounterView outletId={OUTLET_ID} currentStaffId={CURRENT_STAFF_ID} currentStaffName="Priya" />);
    await screen.findByTestId("bill-summary");
    await user.click(screen.getByTestId("item-tile-item-naan"));

    await waitFor(() => expect(billRequests).toBe(2));
    expect(screen.queryByTestId("counter-loading")).toBeNull();
    expect(screen.getByTestId("item-grid")).toBeTruthy();
    expect(screen.getByTestId("bill-line-line-1")).toBeTruthy();
  });

  it("can't take cash against the old total while the bill re-reads after an add (restiq-web#548)", async () => {
    const user = userEvent.setup();
    resumeOrder47();
    let billRequests = 0;
    let releaseBill: () => void = () => undefined;
    stubFetch({
      "GET menu": () => jsonResponse(MENU),
      "GET orders/order-47": () => jsonResponse(counterOrder({ lines: [NAAN_LINE] })),
      "POST orders/order-47/bill": () => {
        billRequests += 1;
        if (billRequests === 1) return jsonResponse(bill("order-47", { subtotalMinor: 6000, totalMinor: 6300 }), 201);
        return new Promise<Response>((resolve) => {
          releaseBill = () => resolve(jsonResponse(bill("order-47", { subtotalMinor: 12000, totalMinor: 12600 }), 201));
        });
      },
      "PATCH orders/order-47/lines/line-1": () => jsonResponse(counterOrder({ lines: [{ ...NAAN_LINE, quantity: 2 }] })),
    });

    render(<CounterView outletId={OUTLET_ID} currentStaffId={CURRENT_STAFF_ID} currentStaffName="Priya" />);
    await user.click(await screen.findByTestId("tender-method-cash"));
    expect(screen.getByTestId("tender-fill-remaining").textContent).toBe("Take ₹63.00 cash");

    await user.click(screen.getByTestId("item-tile-item-naan"));
    await waitFor(() => expect(billRequests).toBe(2));
    expect(screen.getByTestId("tender-fill-remaining")).toHaveProperty("disabled", true);
    expect(screen.getByTestId("tender-fill-remaining").textContent).toBe("Updating total...");
    expect(screen.getByTestId("tender-remaining").textContent).toBe("Updating total...");
    expect(screen.getByTestId("bill-grand-total").textContent).toBe("Updating total...");

    act(() => releaseBill());
    await waitFor(() => expect(screen.getByTestId("tender-fill-remaining").textContent).toBe("Take ₹126.00 cash"));
    expect(screen.getByTestId("tender-fill-remaining")).toHaveProperty("disabled", false);
  });

  it("bumps the existing line's quantity on a repeat tap instead of adding a duplicate line (#129)", async () => {
    const user = userEvent.setup();
    let posts = 0;
    let patches = 0;
    const line = {
      id: "line-1",
      orderId: "order-47",
      itemId: "item-naan",
      variantId: null,
      quantity: 1,
      unitPriceMinor: 6000,
      seatNumber: null,
      addedByStaffId: "staff-priya",
      createdAt: "2026-08-25T09:01:00.000Z",
      modifiers: [],
    };
    stubFetch({
      "GET menu": () => jsonResponse(MENU),
      [`POST outlets/${OUTLET_ID}/counter-orders`]: () => jsonResponse(counterOrder(), 201),
      "POST orders/order-47/bill": () => jsonResponse(bill("order-47"), 201),
      "POST orders/order-47/lines": () => {
        posts += 1;
        return jsonResponse(counterOrder({ lines: [line] }));
      },
      "PATCH orders/order-47/lines/line-1": (init) => {
        patches += 1;
        const body = JSON.parse(String(init?.body)) as { quantity: number };
        return jsonResponse(counterOrder({ lines: [{ ...line, quantity: body.quantity }] }));
      },
    });

    render(<CounterView outletId={OUTLET_ID} currentStaffId={CURRENT_STAFF_ID} currentStaffName="Priya" />);
    await screen.findByTestId("counter-view");

    await user.click(screen.getByTestId("item-tile-item-naan"));
    await waitFor(() => expect(screen.getByTestId("bill-line-line-1")).toBeTruthy());
    await user.click(screen.getByTestId("item-tile-item-naan"));
    await waitFor(() => expect(patches).toBe(1));

    expect(posts).toBe(1);
    // Exactly one line row (row ids are bill-line-<lineId>; child cells carry longer ids).
    expect(screen.queryAllByTestId(/^bill-line-line-\d+$/)).toHaveLength(1);
    expect(screen.getByTestId("bill-line-line-1").textContent).toContain("2");
  });

  it("keeps taps made during a quantity change and sends them once it lands - five fast taps make five (restiq-web#473)", async () => {
    const user = userEvent.setup();
    const quantities: number[] = [];
    let releasePatch: () => void = () => undefined;
    stubFetch({
      "GET menu": () => jsonResponse(MENU),
      [`POST outlets/${OUTLET_ID}/counter-orders`]: () => jsonResponse(counterOrder(), 201),
      "POST orders/order-47/bill": () => jsonResponse(bill("order-47"), 201),
      "POST orders/order-47/lines": () => jsonResponse(counterOrder({ lines: [NAAN_LINE] })),
      "PATCH orders/order-47/lines/line-1": (init) => {
        const { quantity } = JSON.parse(String(init?.body)) as { quantity: number };
        quantities.push(quantity);
        const response = jsonResponse(counterOrder({ lines: [{ ...NAAN_LINE, quantity }] }));
        // The first quantity change hangs on the network while the cashier keeps tapping.
        return quantities.length === 1 ? new Promise<Response>((resolve) => (releasePatch = () => resolve(response))) : response;
      },
    });

    render(<CounterView outletId={OUTLET_ID} currentStaffId={CURRENT_STAFF_ID} currentStaffName="Priya" />);
    await screen.findByTestId("counter-view");
    await user.click(screen.getByTestId("item-tile-item-naan"));
    await waitFor(() => expect(screen.getByTestId("bill-line-line-1")).toBeTruthy());

    for (let i = 0; i < 4; i += 1) await user.click(screen.getByTestId("item-tile-item-naan"));
    act(() => releasePatch());

    await waitFor(() => expect(quantities).toEqual([2, 5]));
    await waitFor(() => expect(screen.getByTestId("bill-line-line-1").textContent).toContain("5"));
  });

  it("Start next order after settling goes back to a fresh screen; the next token comes with its first item", async () => {
    const user = userEvent.setup();
    resumeOrder47();
    let orderCount = 0;

    stubFetch({
      "GET menu": () => jsonResponse(MENU),
      "GET orders/order-47": () => jsonResponse(counterOrder({ status: "sent", lines: [NAAN_LINE] })),
      [`POST outlets/${OUTLET_ID}/counter-orders`]: () => {
        orderCount += 1;
        return jsonResponse(counterOrder({ id: "order-48", tokenNumber: 48 }), 201);
      },
      "POST orders/order-47/bill": () =>
        jsonResponse(bill("order-47", { status: "finalized", finalizedAt: "2026-08-25T09:05:00.000Z", tenders: [{ id: "t1", method: "cash", amountMinor: 0, createdAt: "2026-08-25T09:05:00.000Z" }] }), 201),
      "POST orders/order-48/lines": () => jsonResponse(counterOrder({ id: "order-48", tokenNumber: 48, lines: [{ ...NAAN_LINE, orderId: "order-48" }] }), 201),
      "POST orders/order-48/bill": () => jsonResponse(bill("order-48"), 201),
    });

    render(<CounterView outletId={OUTLET_ID} currentStaffId={CURRENT_STAFF_ID} currentStaffName="Priya" />);
    await screen.findByTestId("counter-settled-panel");
    expect(screen.getByTestId("token-badge-number").textContent).toBe("#47");

    await user.click(screen.getByTestId("counter-start-next-order"));
    await screen.findByTestId("counter-new-order");
    expect(orderCount).toBe(0);

    await user.click(screen.getByTestId("item-tile-item-naan"));
    await waitFor(() => expect(screen.getByTestId("token-badge-number").textContent).toBe("#48"));
    expect(orderCount).toBe(1);
  });
});

describe("CounterView - card terminal (issue #188)", () => {
  it("takes the card through the terminal: approval lands the server-written tender and the bill closes itself with no cashier tender", async () => {
    const user = userEvent.setup();
    const rungUp = counterOrder({
      lines: [
        {
          id: "line-1",
          orderId: "order-47",
          itemId: "item-naan",
          variantId: null,
          quantity: 1,
          unitPriceMinor: 6000,
          seatNumber: null,
          addedByStaffId: "staff-priya",
          createdAt: "2026-08-25T09:01:00.000Z",
          modifiers: [],
        },
      ],
    });
    const openBill = bill("order-47", { subtotalMinor: 6000, taxMinor: 300, totalMinor: 6300 });
    const pending: PaymentIntentView = {
      id: "pi-7",
      billId: openBill.id,
      shareGuestId: null,
      rail: "card_terminal",
      provider: "simulated",
      amountMinor: 6300,
      currency: "INR",
      status: "pending",
      failureReason: null,
      providerRef: null,
      client: { simulated: true },
      createdAt: "2026-08-25T09:02:00.000Z",
      expiresAt: "2099-01-01T00:00:00.000Z",
      succeededAt: null,
      tenderId: null,
    };
    const captured = { id: "tender-c1", method: "card_terminal" as const, amountMinor: 6300, paymentIntentId: "pi-7", riskAcknowledged: false, createdAt: "2026-08-25T09:02:30.000Z" };

    stubFetch({
      "GET menu": () => jsonResponse(MENU),
      "GET orders/order-47": () => jsonResponse(rungUp),
      "POST orders/order-47/bill": () => jsonResponse(openBill, 201),
      [`POST bills/${openBill.id}/intents`]: (init) => {
        expect(JSON.parse(String(init?.body))).toMatchObject({ rail: "card_terminal", amountMinor: 6300 });
        return jsonResponse(pending, 201);
      },
      "GET payment-intents/pi-7": () => jsonResponse({ ...pending, status: "succeeded", succeededAt: "2026-08-25T09:02:30.000Z", tenderId: "tender-c1" }),
      [`GET bills/${openBill.id}`]: () => jsonResponse({ ...openBill, tenders: [captured] }),
      [`POST bills/${openBill.id}/finalize`]: (init) => {
        expect(JSON.parse(String(init?.body)).tenders).toEqual([]);
        return jsonResponse({ ...openBill, status: "finalized", billNumber: 12, finalizedAt: "2026-08-25T09:03:00.000Z", tenders: [captured] });
      },
    });
    resumeOrder47();
    render(<CounterView outletId={OUTLET_ID} currentStaffId={CURRENT_STAFF_ID} currentStaffName="Priya" />);

    await screen.findByTestId("tender-remaining");
    expect(screen.getByTestId("tender-remaining").textContent).toBe("₹63.00");
    expect(screen.queryByTestId("finalize-bill")).toBeNull();

    await user.click(screen.getByTestId("tender-method-card_terminal"));
    expect(screen.getByTestId("tender-fill-remaining").textContent).toBe("Send ₹63.00 to card terminal");
    await user.click(screen.getByTestId("tender-fill-remaining"));

    const paid = await screen.findByTestId("counter-settled-panel");
    expect(paid.textContent).toContain("Paid");
  });
});

describe("CounterView - a card payment still waiting on a reader (restiq-web#468)", () => {
  it("shows the waiting panel with Cancel straight away when the order is reopened", async () => {
    const openBill = bill("order-47", { subtotalMinor: 6000, taxMinor: 300, totalMinor: 6300 });
    const onReader: PaymentIntentView = {
      id: "pi-r1",
      billId: openBill.id,
      shareGuestId: null,
      rail: "card_terminal",
      provider: "stripe",
      amountMinor: 6300,
      currency: "INR",
      status: "pending",
      failureReason: null,
      providerRef: "pi_123",
      client: {},
      createdAt: "2026-08-25T09:02:00.000Z",
      expiresAt: "2099-01-01T00:00:00.000Z",
      succeededAt: null,
      tenderId: null,
      readerId: "rdr-1",
      readerLabel: "Counter 1",
    };
    stubFetch({
      "GET menu": () => jsonResponse(MENU),
      "GET orders/order-47": () => jsonResponse(counterOrder({ lines: [NAAN_LINE] })),
      "POST orders/order-47/bill": () => jsonResponse(openBill, 201),
      [`GET bills/${openBill.id}/intents/active`]: () => jsonResponse({ intent: onReader }),
      "GET payment-intents/pi-r1": () => jsonResponse(onReader),
    });
    resumeOrder47();
    render(<CounterView outletId={OUTLET_ID} currentStaffId={CURRENT_STAFF_ID} currentStaffName="Priya" />);

    expect((await screen.findByTestId("intent-panel")).getAttribute("data-phase")).toBe("showing");
    expect(screen.getByTestId("intent-reader-waiting").textContent).toBe("Tap, insert or swipe on Counter 1");
    expect(screen.getByTestId("intent-cancel")).toBeTruthy();
    expect(screen.queryByTestId("tender-keypad")).toBeNull();
  });
});

describe("CounterView - an item sold out since the menu loaded (restiq-web#374)", () => {
  const DAL = { ...MENU.items[0], id: "item-dal", name: "Dal Makhani", shortName: "Dal Makhani", priceMinor: 22000 };
  const FRESH_MENU: PosMenuView = { ...MENU, items: [MENU.items[0], DAL] };
  const NAAN_SOLD_OUT: PosMenuView = { ...MENU, items: [{ ...MENU.items[0], available: false }, DAL] };

  it("shows the empty order with Discard instead of sticking on the bill, marks the tile sold out, and adds the next item to the same order", async () => {
    const user = userEvent.setup();
    let menuReads = 0;
    const fetchMock = stubFetch({
      "GET menu": () => jsonResponse(menuReads++ === 0 ? FRESH_MENU : NAAN_SOLD_OUT),
      [`POST outlets/${OUTLET_ID}/counter-orders`]: () => jsonResponse(counterOrder(), 201),
      "POST orders/order-47/bill": () => jsonResponse(bill("order-47"), 201),
      "POST orders/order-47/lines": (init) => {
        const body = JSON.parse(String(init?.body)) as { itemId: string };
        if (body.itemId === "item-naan") {
          return jsonResponse({ error: { code: "item_unavailable", message: "This item is currently unavailable" } }, 400);
        }
        return jsonResponse(counterOrder({ lines: [{ ...NAAN_LINE, id: "line-dal", itemId: "item-dal", unitPriceMinor: 22000 }] }), 201);
      },
    });
    render(<CounterView outletId={OUTLET_ID} currentStaffId={CURRENT_STAFF_ID} currentStaffName="Priya" />);
    await screen.findByTestId("counter-view");

    await user.click(screen.getByTestId("item-tile-item-naan"));
    await waitFor(() => expect(screen.getByTestId("counter-action-error").textContent).toContain("This item is currently unavailable"));
    await screen.findByTestId("counter-discard-order");
    expect(screen.queryByText("Loading the bill…")).toBeNull();
    expect(screen.getByTestId("token-badge-number").textContent).toBe("#47");
    await screen.findByTestId("item-tile-unavailable-item-naan");
    expect(menuReads).toBe(2);

    await user.click(screen.getByTestId("item-tile-item-dal"));
    await waitFor(() => expect(screen.getByTestId("bill-line-line-dal")).toBeTruthy());
    const counterOrderPosts = fetchMock.mock.calls.filter(([url, init]) => String(url).includes("counter-orders") && init?.method === "POST");
    expect(counterOrderPosts).toHaveLength(1);
    // A menu refresh must not re-run the resumed-order lookup (it would drop the order in progress).
    expect(fetchMock.mock.calls.some(([url, init]) => (init?.method ?? "GET") === "GET" && String(url).endsWith("/orders/order-47"))).toBe(false);
    expect(sessionStorage.getItem(`pos:counter-order:${CURRENT_STAFF_ID}`)).toBe("order-47");
  });
});

describe("CounterView - pinned pay bar below lg (restiq-web#559)", () => {
  it("shows the item count and total once the order has items, and Pay scrolls to the bill and tender section", async () => {
    const user = userEvent.setup();
    const scrollIntoView = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView;
    resumeOrder47();
    stubFetch({
      "GET menu": () => jsonResponse(MENU),
      "GET orders/order-47": () => jsonResponse(counterOrder({ lines: [{ ...NAAN_LINE, quantity: 2 }] })),
      "POST orders/order-47/bill": () => jsonResponse(bill("order-47", { subtotalMinor: 12000, taxMinor: 600, totalMinor: 12600 })),
    });
    render(<CounterView outletId={OUTLET_ID} currentStaffId={CURRENT_STAFF_ID} currentStaffName="Priya" />);

    const bar = await screen.findByTestId("counter-pay-bar");
    expect(bar.textContent).toContain("2 items");
    const pay = screen.getByTestId("counter-pay-bar-pay");
    expect(pay.textContent).toBe("Pay ₹126.00");
    expect(pay.className).toContain("min-h-11");
    await user.click(pay);
    expect(scrollIntoView).toHaveBeenCalledTimes(1);
    expect(scrollIntoView.mock.contexts[0]).toBe(screen.getByTestId("counter-tender-section"));
  });

  it("is not shown on an empty order", async () => {
    resumeOrder47();
    stubFetch({
      "GET menu": () => jsonResponse(MENU),
      "GET orders/order-47": () => jsonResponse(counterOrder()),
      "POST orders/order-47/bill": () => jsonResponse(bill("order-47")),
    });
    render(<CounterView outletId={OUTLET_ID} currentStaffId={CURRENT_STAFF_ID} currentStaffName="Priya" />);

    await screen.findByTestId("counter-discard-order");
    expect(screen.queryByTestId("counter-pay-bar")).toBeNull();
  });
});
