// Component tests for the real P8 bill & settle screen, reconciled
// (restiq-web#98) against the real, merged restiq-backend `src/pos/bills/*`
// contract - every stubbed route/shape below is the real one (bills.dtos.ts/
// bills.controller.ts, read directly), not a self-authored guess.
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BillSettleView } from "./bill-settle-view";
import type { BillView } from "./bill-state";
import type { PaymentIntentView } from "@/lib/payment-intent";
import type { PosMenuView, RawOrder } from "../order-taking-state";

const ORDER_ID = "order-1042";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

const MENU: PosMenuView = {
  currency: "INR",
  categories: [{ id: "cat-mains", name: "Mains", sortOrder: 0 }],
  items: [
    {
      id: "item-risotto",
      categoryId: "cat-mains",
      name: "Truffle Mushroom Risotto",
      shortName: "Risotto",
      available: true,
      priceMinor: 39000,
      variants: [],
      modifierGroups: [],
    },
  ],
};

function rawOrder(overrides: Partial<RawOrder> = {}): RawOrder {
  return {
    id: ORDER_ID,
    tenantId: "tenant-1",
    outletId: "outlet-1",
    tableId: "table-4",
    tableLabel: "T4",
    ownerId: "staff-1",
    status: "sent",
    tokenNumber: null,
    createdAt: "2026-08-25T09:00:00.000Z",
    updatedAt: "2026-08-25T09:30:00.000Z",
    lines: [
      {
        id: "line-1",
        orderId: ORDER_ID,
        itemId: "item-risotto",
        variantId: null,
        quantity: 2,
        unitPriceMinor: 39000,
        seatNumber: 1,
        addedByStaffId: "staff-1",
        createdAt: "2026-08-25T09:05:00.000Z",
        modifiers: [],
      },
    ],
    ...overrides,
  };
}

function makeBill(overrides: Partial<BillView> = {}): BillView {
  return {
    id: "bill-1",
    orderId: ORDER_ID,
    billNumber: null,
    status: "open",
    subtotalMinor: 78000,
    taxMinor: 3900, // bill-core.ts's flat 5% placeholder
    discountMinor: null,
    discountReason: null,
    totalMinor: 81900,
    createdAt: "2026-08-25T10:00:00.000Z",
    finalizedAt: null,
    tenders: [],
    ...overrides,
  };
}

function stubFetch(handlers: Partial<Record<string, (init?: RequestInit) => Response | Promise<Response>>> = {}) {
  const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? "GET";
    const key = `${method} ${url.replace(/^.*\/pos\/api\//, "")}`;

    if (handlers[key]) return Promise.resolve(handlers[key]!(init));
    if (key === `GET orders/${ORDER_ID}`) return Promise.resolve(jsonResponse(rawOrder()));
    if (key === "GET menu") return Promise.resolve(jsonResponse(MENU));
    if (key.startsWith("GET shifts/current")) return Promise.resolve(jsonResponse({ id: "shift-1" }));
    if (key === `POST orders/${ORDER_ID}/bill`) return Promise.resolve(jsonResponse(makeBill(), 201));
    return Promise.resolve(jsonResponse({ error: { code: "not_found", message: `unhandled ${key}` } }, 404));
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  window.sessionStorage.clear();
});

describe("BillSettleView - loading", () => {
  it("creates the bill for this order (a real 201) and shows its subtotal/tax/total", async () => {
    stubFetch();
    render(<BillSettleView orderId={ORDER_ID} />);

    await screen.findByTestId("bill-summary");
    expect(screen.getByTestId("bill-line-line-1")).toBeTruthy();
    expect(screen.getByTestId("bill-grand-total").textContent).toBe("₹819.00");
  });

  it("shows the real table label in the header, never the raw table id (regression for #96)", async () => {
    stubFetch();
    render(<BillSettleView orderId={ORDER_ID} />);

    const summary = await screen.findByTestId("bill-summary");
    expect(summary.textContent).toContain("Table T4");
    expect(summary.textContent).not.toContain("table-4");
  });

  it("renders the same bill on a 200 (an order that already has one) - restiq-backend#98 made the POST idempotent per order", async () => {
    stubFetch({
      [`POST orders/${ORDER_ID}/bill`]: () => jsonResponse(makeBill({ id: "bill-existing" }), 200),
    });

    render(<BillSettleView orderId={ORDER_ID} />);

    const summary = await screen.findByTestId("bill-summary");
    expect(summary.textContent).toContain("₹819.00");
  });

  it("reopens correctly in a fresh tab with no storage at all, and never touches sessionStorage (a repeat POST for an already-billed order just returns 200)", async () => {
    const originalDescriptor = Object.getOwnPropertyDescriptor(window, "sessionStorage")!;
    Object.defineProperty(window, "sessionStorage", {
      configurable: true,
      get(): never {
        throw new Error("sessionStorage should not be touched - the settle screen no longer caches a bill id");
      },
    });
    try {
      stubFetch({
        [`POST orders/${ORDER_ID}/bill`]: () => jsonResponse(makeBill({ id: "bill-existing" }), 200),
      });
      render(<BillSettleView orderId={ORDER_ID} />);
      await screen.findByTestId("bill-summary");
    } finally {
      Object.defineProperty(window, "sessionStorage", originalDescriptor);
    }
  });

  it("explains whose order it is when the bill can't be opened (SE-23)", async () => {
    stubFetch({
      [`POST orders/${ORDER_ID}/bill`]: () => jsonResponse({ error: { code: "not_owner", message: "This order belongs to Asha. Take it over first to make changes." } }, 403),
    });
    render(<BillSettleView orderId={ORDER_ID} />);
    await waitFor(() => expect(screen.getByTestId("bill-settle-error").textContent).toContain("This order belongs to Asha"));
  });

  it("shows the error state on a genuine 409 (an order closed with no bill ever created)", async () => {
    stubFetch({
      [`POST orders/${ORDER_ID}/bill`]: () => jsonResponse({ error: { code: "conflict", message: "This order is already closed" } }, 409),
    });

    render(<BillSettleView orderId={ORDER_ID} />);

    expect(await screen.findByTestId("bill-settle-error")).toBeTruthy();
  });
});

/** A finalize that echoes the posted tenders back on a finalized bill. */
function finalizeEcho(base: Partial<BillView> = {}) {
  return (init?: RequestInit) => {
    const body = JSON.parse(String(init?.body)) as { tenders: { method: string; amountMinor: number }[] };
    return jsonResponse(
      makeBill({
        ...base,
        status: "finalized",
        finalizedAt: "2026-08-25T10:05:00.000Z",
        tenders: body.tenders.map((t, i) => ({ id: `tender-${i}`, method: t.method as "cash", amountMinor: t.amountMinor, createdAt: "2026-08-25T10:05:00.000Z" })),
      }),
    );
  };
}

type FetchMock = ReturnType<typeof stubFetch>;

function finalizeCalls(fetchMock: FetchMock) {
  return fetchMock.mock.calls.filter(([input, init]) => String(input).endsWith("/bills/bill-1/finalize") && init?.method === "POST");
}

function postedTenders(fetchMock: FetchMock, call = 0): unknown {
  return JSON.parse(String(finalizeCalls(fetchMock)[call][1]?.body)).tenders;
}

/** Opens "Different amount" and keys whole rupees / dollars. */
async function keyAmount(digits: string) {
  if (!screen.queryByTestId("tender-keypad-amount-display")) await userEvent.click(screen.getByTestId("tender-different-amount"));
  for (const digit of digits) {
    await userEvent.click(screen.getByTestId(`tender-keypad-amount-digit-${digit}`));
  }
}

describe("BillSettleView - choosing how to pay (restiq-web#469)", () => {
  it("preselects no method and offers nothing to record until one is chosen", async () => {
    const fetchMock = stubFetch();
    render(<BillSettleView orderId={ORDER_ID} />);
    await screen.findByTestId("bill-summary");

    expect(screen.getByTestId("tender-remaining").textContent).toBe("₹819.00");
    for (const method of ["card_terminal", "cash", "upi_manual", "external"]) {
      expect(screen.getByTestId(`tender-method-${method}`).getAttribute("aria-pressed")).toBe("false");
    }
    expect(screen.getByTestId("tender-method-card_terminal").textContent).toBe("Card");
    expect(screen.getByTestId("tender-method-external").textContent).toBe("Other");
    expect(screen.queryByTestId("tender-fill-remaining")).toBeNull();
    expect(screen.queryByTestId("tender-different-amount")).toBeNull();
    expect(screen.queryByTestId("tender-keypad-amount-display")).toBeNull();
    expect(screen.queryByTestId("finalize-bill")).toBeNull();
    expect(finalizeCalls(fetchMock)).toHaveLength(0);
  });

  it("names each method's exact-amount action with the money in it", async () => {
    stubFetch();
    render(<BillSettleView orderId={ORDER_ID} />);
    await screen.findByTestId("bill-summary");

    await userEvent.click(screen.getByTestId("tender-method-cash"));
    expect(screen.getByTestId("tender-method-cash").getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByTestId("tender-fill-remaining").textContent).toBe("Take ₹819.00 cash");
    await userEvent.click(screen.getByTestId("tender-method-upi_manual"));
    expect(screen.getByTestId("tender-fill-remaining").textContent).toBe("Record ₹819.00 UPI");
    await userEvent.click(screen.getByTestId("tender-method-external"));
    expect(screen.getByTestId("tender-fill-remaining").textContent).toBe("Record ₹819.00 paid elsewhere");
    await userEvent.click(screen.getByTestId("tender-method-card_terminal"));
    expect(screen.getByTestId("tender-fill-remaining").textContent).toBe("Send ₹819.00 to card terminal");
    // The keypad stays out of the way until asked for.
    expect(screen.queryByTestId("tender-keypad-amount-display")).toBeNull();
  });

  it("cash exact: one tap closes the bill once with the cash tender and shows Paid with Back to tables, Print receipt and Refund", async () => {
    const fetchMock = stubFetch({ "POST bills/bill-1/finalize": finalizeEcho() });
    render(<BillSettleView orderId={ORDER_ID} />);
    await screen.findByTestId("bill-summary");

    await userEvent.click(screen.getByTestId("tender-method-cash"));
    await userEvent.click(screen.getByTestId("tender-fill-remaining"));

    const panel = await screen.findByTestId("bill-finalised-panel");
    expect(panel.textContent).toContain("Paid");
    expect(screen.getByTestId("paid-total").textContent).toBe("₹819.00");
    expect(finalizeCalls(fetchMock)).toHaveLength(1);
    expect(postedTenders(fetchMock)).toEqual([{ method: "cash", amountMinor: 81900, tenderedMinor: 81900 }]);
    expect(screen.getByTestId("paid-back-to-tables").getAttribute("href")).toBe("/pos/table-map");
    expect(screen.getByTestId("paid-print-receipt").textContent).toBe("Print receipt");
    expect(screen.getByTestId("paid-refund-link").getAttribute("href")).toBe(`/pos/orders/refund?orderId=${ORDER_ID}&billId=bill-1`);
    expect(screen.queryByTestId("finalised-change-due")).toBeNull();
  });
});

describe("BillSettleView - different amount", () => {
  it("records a part payment locally (no network call), leaves the rest due and asks for the next method again", async () => {
    const fetchMock = stubFetch();
    render(<BillSettleView orderId={ORDER_ID} />);
    await screen.findByTestId("bill-summary");

    await userEvent.click(screen.getByTestId("tender-method-cash"));
    await keyAmount("500");
    expect(screen.getByTestId("tender-add").textContent).toBe("Take ₹500.00 cash");
    await userEvent.click(screen.getByTestId("tender-add"));

    expect(screen.getByTestId("tender-remaining").textContent).toBe("₹319.00");
    expect(screen.getByTestId("tender-captured-list").textContent).toContain("₹500.00");
    expect(screen.getByTestId("tender-method-cash").getAttribute("aria-pressed")).toBe("false");
    expect(screen.queryByTestId("tender-fill-remaining")).toBeNull();
    expect(fetchMock.mock.calls.some(([input]) => String(input).includes("/finalize") || String(input).includes("/tenders"))).toBe(false);
  });

  it("keys whole rupees and shows the amount live while typing (issues #306, #406)", async () => {
    stubFetch();
    render(<BillSettleView orderId={ORDER_ID} />);
    await screen.findByTestId("bill-summary");

    await userEvent.click(screen.getByTestId("tender-method-cash"));
    await keyAmount("60");
    expect(screen.getByTestId("tender-keypad-amount-display").textContent).toBe("₹60.00");
    await userEvent.click(screen.getByTestId("tender-add"));
    expect(screen.getByTestId("tender-captured-0").textContent).toContain("₹60.00");
    expect(screen.getByTestId("tender-remaining").textContent).toBe("₹759.00");
  });

  it("asks before adding cash over 10x what is still due, and Re-enter keeps the keyed amount out (issue #406)", async () => {
    stubFetch({ "POST bills/bill-1/finalize": finalizeEcho() });
    render(<BillSettleView orderId={ORDER_ID} />);
    await screen.findByTestId("bill-summary");

    // ₹10,000.00 on an ₹819.00 bill - the classic "keyed cents as rupees" slip.
    await userEvent.click(screen.getByTestId("tender-method-cash"));
    await keyAmount("10000");
    await userEvent.click(screen.getByTestId("tender-add"));
    expect(screen.getByTestId("tender-large-cash-confirm").textContent).toContain("₹10,000.00");
    expect(screen.queryByTestId("tender-captured-list")).toBeNull();

    await userEvent.click(screen.getByTestId("tender-large-cash-cancel"));
    expect(screen.queryByTestId("tender-large-cash-confirm")).toBeNull();
    expect(screen.queryByTestId("tender-captured-list")).toBeNull();

    await keyAmount("10000");
    await userEvent.click(screen.getByTestId("tender-add"));
    await userEvent.click(screen.getByTestId("tender-large-cash-accept"));
    expect((await screen.findByTestId("finalised-change-due")).textContent).toBe("Change due ₹9,181.00");
  });

  it("removes a pending tender", async () => {
    stubFetch();
    render(<BillSettleView orderId={ORDER_ID} />);
    await screen.findByTestId("bill-summary");

    await userEvent.click(screen.getByTestId("tender-method-cash"));
    await keyAmount("500");
    await userEvent.click(screen.getByTestId("tender-add"));
    expect(screen.getByTestId("tender-remaining").textContent).toBe("₹319.00");

    await userEvent.click(screen.getByTestId("tender-remove-0"));
    expect(screen.getByTestId("tender-remaining").textContent).toBe("₹819.00");
  });
});

describe("BillSettleView - print bill (issues #160, #224)", () => {
  it("sends the open bill straight to the printer - no invoice page in between", async () => {
    const fetchMock = stubFetch({ "POST bills/bill-1/print": () => jsonResponse({ id: "job-1" }, 201) });
    render(<BillSettleView orderId={ORDER_ID} />);

    await screen.findByTestId("bill-summary");
    const printBill = screen.getByTestId("print-bill");
    expect(printBill.getAttribute("href")).toBeNull();
    await userEvent.click(printBill);

    await waitFor(() => expect(printBill.textContent).toBe("Sent to printer"));
    expect(fetchMock.mock.calls.some(([input, init]) => String(input).endsWith("/bills/bill-1/print") && init?.method === "POST")).toBe(true);
  });

  it("says so when the print job can't be sent", async () => {
    stubFetch({ "POST bills/bill-1/print": () => jsonResponse({ error: { code: "boom", message: "boom" } }, 500) });
    render(<BillSettleView orderId={ORDER_ID} />);

    await screen.findByTestId("bill-summary");
    await userEvent.click(screen.getByTestId("print-bill"));
    await waitFor(() => expect(screen.getByTestId("print-bill").textContent).toBe("Couldn't send"));
  });
});

describe("BillSettleView - no shift open (restiq-web#341)", () => {
  it("asks the cashier to open a shift before taking cash, but still takes a payment recorded elsewhere", async () => {
    const fetchMock = stubFetch({
      [`GET shifts/current?outletId=${encodeURIComponent(rawOrder().outletId)}`]: () => jsonResponse({ error: { code: "not_found", message: "No open shift for this outlet" } }, 404),
    });
    render(<BillSettleView orderId={ORDER_ID} />);
    await screen.findByTestId("bill-summary");

    await userEvent.click(screen.getByTestId("tender-method-cash"));
    await screen.findByTestId("tender-shift-required");
    expect(screen.getByTestId("tender-open-shift").getAttribute("href")).toBe("/pos/shift");
    expect(screen.getByTestId("tender-fill-remaining")).toHaveProperty("disabled", true);
    await userEvent.click(screen.getByTestId("tender-different-amount"));
    expect(screen.getByTestId("tender-add")).toHaveProperty("disabled", true);

    await userEvent.click(screen.getByTestId("tender-method-external"));
    expect(screen.queryByTestId("tender-shift-required")).toBeNull();
    await userEvent.type(screen.getByTestId("tender-external-reference"), "EFT-1");
    expect(screen.getByTestId("tender-fill-remaining")).toHaveProperty("disabled", false);
    expect(fetchMock.mock.calls.some(([input]) => String(input).includes("/finalize"))).toBe(false);
  });
});

describe("BillSettleView - paid elsewhere (issue #224)", () => {
  it("needs a reference first, then the exact amount closes the bill with it", async () => {
    const fetchMock = stubFetch({ "POST bills/bill-1/finalize": finalizeEcho() });
    render(<BillSettleView orderId={ORDER_ID} />);
    await screen.findByTestId("bill-summary");

    await userEvent.click(screen.getByTestId("tender-method-external"));
    expect(screen.getByTestId("tender-fill-remaining")).toHaveProperty("disabled", true);

    await userEvent.type(screen.getByTestId("tender-external-reference"), "EFT-004512");
    await userEvent.click(screen.getByTestId("tender-fill-remaining"));

    await screen.findByTestId("bill-finalised-panel");
    expect(postedTenders(fetchMock)).toEqual([{ method: "external", amountMinor: 81900, reference: "EFT-004512" }]);
  });
});

describe("BillSettleView - the bill closes itself (restiq-web#469)", () => {
  it("takes ₹1000 cash on an ₹819 bill, closes at once, shows ₹181 change and posts the cash net of change (issue #306)", async () => {
    const fetchMock = stubFetch({ "POST bills/bill-1/finalize": finalizeEcho() });
    render(<BillSettleView orderId={ORDER_ID} />);
    await screen.findByTestId("bill-summary");

    await userEvent.click(screen.getByTestId("tender-method-cash"));
    await keyAmount("1000");
    await userEvent.click(screen.getByTestId("tender-add"));

    expect((await screen.findByTestId("finalised-change-due")).textContent).toBe("Change due ₹181.00");
    expect(finalizeCalls(fetchMock)).toHaveLength(1);
    expect(postedTenders(fetchMock)).toEqual([{ method: "cash", amountMinor: 81900, tenderedMinor: 100000 }]);
  });

  it("CU-11: rounds rupee cash to the nearest rupee - ₹1,000 note on a ₹890.40 bill gives ₹110 change; ₹890 is posted with ₹1,000 tendered (restiq-web#377)", async () => {
    const odd = { subtotalMinor: 84800, taxMinor: 4240, totalMinor: 89040 };
    const fetchMock = stubFetch({
      [`POST orders/${ORDER_ID}/bill`]: () => jsonResponse(makeBill(odd), 201),
      "POST bills/bill-1/finalize": finalizeEcho(odd),
    });
    render(<BillSettleView orderId={ORDER_ID} />);
    await screen.findByTestId("bill-summary");

    await userEvent.click(screen.getByTestId("tender-method-cash"));
    expect(screen.getByTestId("tender-cash-rounded").textContent).toBe("Cash to collect ₹890.00 · round off -₹0.40");
    expect(screen.getByTestId("tender-fill-remaining").textContent).toBe("Take ₹890.00 cash");
    await userEvent.click(screen.getByTestId("tender-different-amount"));
    await userEvent.click(screen.getByTestId("tender-quick-note-100000"));

    expect((await screen.findByTestId("finalised-change-due")).textContent).toBe("Change due ₹110.00");
    expect(postedTenders(fetchMock)).toEqual([{ method: "cash", amountMinor: 89000, tenderedMinor: 100000 }]);
  });

  it("restiq-web#377: rounds Australian cash to 5 cents - A$12.33 is taken as A$12.35 and posted that way", async () => {
    const aud = { subtotalMinor: 1233, taxMinor: 112, totalMinor: 1233, pricesIncludeTax: true };
    const fetchMock = stubFetch({
      "GET menu": () => jsonResponse({ ...MENU, currency: "AUD" }),
      [`POST orders/${ORDER_ID}/bill`]: () => jsonResponse(makeBill(aud), 201),
      "POST bills/bill-1/finalize": finalizeEcho(aud),
    });
    render(<BillSettleView orderId={ORDER_ID} />);
    await screen.findByTestId("bill-summary");

    await userEvent.click(screen.getByTestId("tender-method-cash"));
    expect(screen.getByTestId("tender-cash-rounded").textContent).toBe("Cash to collect A$12.35 · round off +A$0.02");
    expect(screen.getByTestId("tender-fill-remaining").textContent).toBe("Take A$12.35 cash");
    await userEvent.click(screen.getByTestId("tender-fill-remaining"));

    await screen.findByTestId("bill-finalised-panel");
    expect(screen.queryByTestId("finalised-change-due")).toBeNull();
    expect(postedTenders(fetchMock)).toEqual([{ method: "cash", amountMinor: 1235, tenderedMinor: 1235 }]);
  });

  it("does not close on a part payment; the second tender that covers the total closes it once with both", async () => {
    const fetchMock = stubFetch({ "POST bills/bill-1/finalize": finalizeEcho() });
    render(<BillSettleView orderId={ORDER_ID} />);
    await screen.findByTestId("bill-summary");

    await userEvent.click(screen.getByTestId("tender-method-upi_manual"));
    await keyAmount("300");
    await userEvent.click(screen.getByTestId("tender-add"));
    expect(finalizeCalls(fetchMock)).toHaveLength(0);
    expect(screen.queryByTestId("finalize-bill")).toBeNull();

    await userEvent.click(screen.getByTestId("tender-method-cash"));
    await userEvent.click(screen.getByTestId("tender-fill-remaining"));
    await screen.findByTestId("bill-finalised-panel");
    expect(finalizeCalls(fetchMock)).toHaveLength(1);
    expect(postedTenders(fetchMock)).toEqual([
      { method: "upi_manual", amountMinor: 30000 },
      { method: "cash", amountMinor: 51900, tenderedMinor: 51900 },
    ]);
  });

  it("shows the error when the automatic close fails, does not retry by itself, and Close bill tries again", async () => {
    let attempts = 0;
    const fetchMock = stubFetch({
      "POST bills/bill-1/finalize": (init) => {
        attempts += 1;
        return attempts === 1 ? jsonResponse({ error: { code: "shift_not_open", message: "Open a shift first." } }, 409) : finalizeEcho()(init);
      },
    });
    render(<BillSettleView orderId={ORDER_ID} />);
    await screen.findByTestId("bill-summary");

    await userEvent.click(screen.getByTestId("tender-method-cash"));
    await userEvent.click(screen.getByTestId("tender-fill-remaining"));

    expect((await screen.findByTestId("finalize-error")).textContent).toBe("Open a shift first.");
    const retry = screen.getByTestId("finalize-bill");
    expect(retry.textContent).toBe("Close bill");
    expect(finalizeCalls(fetchMock)).toHaveLength(1);

    await userEvent.click(retry);
    await screen.findByTestId("bill-finalised-panel");
    expect(finalizeCalls(fetchMock)).toHaveLength(2);
  });

  it("opening a bill already covered (a card payment landed before a reload) shows Close bill and does not close by itself", async () => {
    const captured = { id: "tender-t1", method: "card_terminal" as const, amountMinor: 81900, paymentIntentId: "pi-1", riskAcknowledged: false, createdAt: "2026-09-09T10:00:30.000Z" };
    const fetchMock = stubFetch({
      [`POST orders/${ORDER_ID}/bill`]: () => jsonResponse(makeBill({ tenders: [captured] }), 200),
      "POST bills/bill-1/finalize": () => jsonResponse(makeBill({ status: "finalized", finalizedAt: "2026-09-09T10:01:00.000Z", tenders: [captured] })),
    });
    render(<BillSettleView orderId={ORDER_ID} />);

    const closeBill = await screen.findByTestId("finalize-bill");
    expect(closeBill.textContent).toBe("Close bill");
    expect(screen.getByTestId("tender-remaining").textContent).toBe("₹0.00");
    expect(screen.queryByTestId("tender-method-group")).toBeNull();
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(finalizeCalls(fetchMock)).toHaveLength(0);

    await userEvent.click(closeBill);
    await screen.findByTestId("bill-finalised-panel");
    expect(postedTenders(fetchMock)).toEqual([]);
  });
});

describe("BillSettleView - discount", () => {
  it("applies a below-threshold discount locally with just a plain reason, no manager PIN dialog, no network call", async () => {
    const fetchMock = stubFetch();
    render(<BillSettleView orderId={ORDER_ID} />);

    await screen.findByTestId("bill-summary");
    await userEvent.click(screen.getByTestId("bill-add-discount"));
    await screen.findByTestId("discount-dialog");

    await userEvent.click(screen.getByTestId("discount-amount-digit-5"));
    expect(screen.queryByTestId("manager-pin-dialog")).toBeNull();
    await userEvent.type(screen.getByTestId("discount-reason"), "Regular guest");
    await userEvent.click(screen.getByTestId("discount-apply"));

    await waitFor(() => expect(screen.queryByTestId("discount-dialog")).toBeNull());
    // 5% of ₹780.00 subtotal = ₹39.00 off.
    expect(screen.getByText(/Discount — Regular guest/)).toBeTruthy();
    expect(screen.getByTestId("bill-grand-total").textContent).toBe("₹780.00");
    expect(fetchMock.mock.calls.some(([input]) => String(input).includes("/discount"))).toBe(false);
  });

  it("removes an applied discount from the reopened dialog, back to the undiscounted total (restiq-web#544)", async () => {
    stubFetch();
    render(<BillSettleView orderId={ORDER_ID} />);

    await screen.findByTestId("bill-summary");
    const undiscounted = screen.getByTestId("bill-grand-total").textContent;
    await userEvent.click(screen.getByTestId("bill-add-discount"));
    await userEvent.click(await screen.findByTestId("discount-amount-digit-1"));
    await userEvent.click(screen.getByTestId("discount-amount-digit-0"));
    await userEvent.type(screen.getByTestId("discount-reason"), "Regular guest");
    await userEvent.click(screen.getByTestId("discount-apply"));
    await waitFor(() => expect(screen.queryByTestId("discount-dialog")).toBeNull());
    expect(screen.getByTestId("bill-grand-total").textContent).not.toBe(undiscounted);

    await userEvent.click(screen.getByTestId("bill-add-discount"));
    await userEvent.click(await screen.findByTestId("discount-remove"));

    await waitFor(() => expect(screen.queryByTestId("discount-dialog")).toBeNull());
    expect(screen.getByTestId("bill-grand-total").textContent).toBe(undiscounted);
    expect(screen.queryByText(/Discount — /)).toBeNull();
    expect(screen.getByTestId("bill-add-discount").textContent).toContain("Add discount");
  });

  it("routes an above-threshold discount through the reused ManagerPinDialog, applied locally until the bill closes", async () => {
    stubFetch();
    render(<BillSettleView orderId={ORDER_ID} />);

    await screen.findByTestId("bill-summary");
    await userEvent.click(screen.getByTestId("bill-add-discount"));
    await screen.findByTestId("discount-dialog");

    // 25% of ₹780.00 = ₹195.00, above the real 20%-of-subtotal threshold.
    await userEvent.click(screen.getByTestId("discount-amount-digit-2"));
    await userEvent.click(screen.getByTestId("discount-amount-digit-5"));
    expect(screen.getByTestId("discount-requires-approval")).toBeTruthy();
    expect(screen.queryByTestId("discount-reason")).toBeNull();

    await userEvent.click(screen.getByTestId("discount-continue-to-approval"));
    const dialog = await screen.findByTestId("manager-pin-dialog");
    expect(within(dialog).getByTestId("manager-pin-dialog-title").textContent).toContain("Discount above threshold");
    expect(within(dialog).getByTestId("manager-pin-summary").textContent).toBe("Discount 25% (₹195.00). The PIN is checked when the bill is closed.");

    await userEvent.click(within(dialog).getByTestId("manager-pin-dialog-digit-1"));
    await userEvent.click(within(dialog).getByTestId("manager-pin-dialog-digit-2"));
    await userEvent.click(within(dialog).getByTestId("manager-pin-dialog-digit-3"));
    await userEvent.click(within(dialog).getByTestId("manager-pin-dialog-digit-4"));
    expect(within(dialog).getByTestId("manager-pin-dialog-confirm")).toHaveProperty("disabled", true);

    await userEvent.selectOptions(within(dialog).getByTestId("manager-pin-dialog-reason-select"), "regular-guest");
    await userEvent.click(within(dialog).getByTestId("manager-pin-dialog-confirm"));

    await waitFor(() => expect(screen.queryByTestId("manager-pin-dialog")).toBeNull());
    expect(screen.getByText(/Discount — Regular guest/)).toBeTruthy();
    expect(screen.getByTestId("bill-grand-total").textContent).toBe("₹624.00");
  });

  it("posts the discount with the tender that closes the bill", async () => {
    const fetchMock = stubFetch({ "POST bills/bill-1/finalize": finalizeEcho() });
    render(<BillSettleView orderId={ORDER_ID} />);
    await screen.findByTestId("bill-summary");

    await userEvent.click(screen.getByTestId("bill-add-discount"));
    await userEvent.click(await screen.findByTestId("discount-amount-digit-5"));
    await userEvent.type(screen.getByTestId("discount-reason"), "Regular guest");
    await userEvent.click(screen.getByTestId("discount-apply"));
    await waitFor(() => expect(screen.queryByTestId("discount-dialog")).toBeNull());

    await userEvent.click(screen.getByTestId("tender-method-cash"));
    expect(screen.getByTestId("tender-fill-remaining").textContent).toBe("Take ₹780.00 cash");
    await userEvent.click(screen.getByTestId("tender-fill-remaining"));
    await screen.findByTestId("bill-finalised-panel");
    const body = JSON.parse(String(finalizeCalls(fetchMock)[0][1]?.body)) as { discountMinor: number; discountReason: string; tenders: unknown[] };
    expect(body.discountMinor).toBe(3900);
    expect(body.discountReason).toBe("Regular guest");
    expect(body.tenders).toEqual([{ method: "cash", amountMinor: 78000, tenderedMinor: 78000 }]);
  });

  it("hides Add discount once money is taken, and offers it again when that tender is removed", async () => {
    stubFetch();
    render(<BillSettleView orderId={ORDER_ID} />);
    await screen.findByTestId("bill-summary");
    expect(screen.getByTestId("bill-add-discount")).toBeTruthy();

    await userEvent.click(screen.getByTestId("tender-method-cash"));
    await keyAmount("100");
    await userEvent.click(screen.getByTestId("tender-add"));
    expect(screen.queryByTestId("bill-add-discount")).toBeNull();

    await userEvent.click(screen.getByTestId("tender-remove-0"));
    expect(screen.getByTestId("bill-add-discount")).toBeTruthy();
  });
});

describe("BillSettleView - a refused discount PIN (restiq-web#529)", () => {
  async function enterPin(digits: string) {
    const dialog = await screen.findByTestId("manager-pin-dialog");
    for (const digit of digits) await userEvent.click(within(dialog).getByTestId(`manager-pin-dialog-digit-${digit}`));
    const select = within(dialog).getByTestId("manager-pin-dialog-reason-select") as HTMLSelectElement;
    await userEvent.selectOptions(select, select.options[1].value);
    await userEvent.click(within(dialog).getByTestId("manager-pin-dialog-confirm"));
    await waitFor(() => expect(screen.queryByTestId("manager-pin-dialog")).toBeNull());
  }

  async function discountThenPayCash() {
    await screen.findByTestId("bill-summary");
    await userEvent.click(screen.getByTestId("bill-add-discount"));
    await userEvent.click(await screen.findByTestId("discount-amount-digit-2"));
    await userEvent.click(screen.getByTestId("discount-amount-digit-5"));
    await userEvent.click(screen.getByTestId("discount-continue-to-approval"));
    await enterPin("1234");
    await userEvent.click(screen.getByTestId("tender-method-cash"));
    await userEvent.click(screen.getByTestId("tender-fill-remaining"));
  }

  function finalizeBodies(fetchMock: ReturnType<typeof stubFetch>) {
    return finalizeCalls(fetchMock).map((call) => JSON.parse(String(call[1]?.body)) as { discountMinor?: number; managerPin?: string });
  }

  const wrongPin = () => jsonResponse({ error: { code: "invalid_credentials", message: "Incorrect manager PIN" } }, 401);

  it("shows the panel instead of the bare error, and Re-enter manager PIN closes the bill with the new PIN and the same discount", async () => {
    let attempts = 0;
    const fetchMock = stubFetch({
      "POST bills/bill-1/finalize": (init) => {
        attempts += 1;
        return attempts === 1 ? wrongPin() : finalizeEcho()(init);
      },
    });
    render(<BillSettleView orderId={ORDER_ID} />);
    await discountThenPayCash();

    const panel = await screen.findByTestId("discount-pin-rejected");
    expect(panel.textContent).toContain("The manager PIN for the discount was not accepted. The bill is not closed.");
    expect(screen.queryByTestId("finalize-error")).toBeNull();
    expect(screen.queryByTestId("bill-add-discount")).toBeNull();

    await userEvent.click(screen.getByTestId("discount-pin-reenter"));
    expect((await screen.findByTestId("manager-pin-summary")).textContent).toBe("Discount ₹195.00. The PIN is checked when the bill is closed.");
    await enterPin("5678");

    await screen.findByTestId("bill-finalised-panel");
    expect(finalizeBodies(fetchMock).map((body) => [body.discountMinor, body.managerPin])).toEqual([
      [19500, "1234"],
      [19500, "5678"],
    ]);
  });

  it("Remove discount clears the panel and the total goes back up, leaving the rest to collect", async () => {
    stubFetch({ "POST bills/bill-1/finalize": wrongPin });
    render(<BillSettleView orderId={ORDER_ID} />);
    await discountThenPayCash();

    await userEvent.click(await screen.findByTestId("discount-pin-remove"));
    expect(screen.queryByTestId("discount-pin-rejected")).toBeNull();
    expect(screen.getByTestId("bill-grand-total").textContent).toBe("₹819.00");
    expect(screen.getByTestId("tender-remaining").textContent).toBe("₹195.00");
  });

  it("any other close failure still shows the plain error line", async () => {
    stubFetch({ "POST bills/bill-1/finalize": () => jsonResponse({ error: { code: "shift_not_open", message: "Open a shift first." } }, 409) });
    render(<BillSettleView orderId={ORDER_ID} />);
    await discountThenPayCash();

    expect((await screen.findByTestId("finalize-error")).textContent).toBe("Open a shift first.");
    expect(screen.queryByTestId("discount-pin-rejected")).toBeNull();
  });
});

describe("BillSettleView - a bill already paid", () => {
  it("opens on the Paid panel with Back to tables, Print receipt and Refund, and nothing that changes the bill (issue #277 reverses #226)", async () => {
    stubFetch({
      [`POST orders/${ORDER_ID}/bill`]: () => jsonResponse(makeBill({ status: "finalized", finalizedAt: "2026-08-25T10:05:00.000Z", tenders: [{ id: "t1", method: "cash", amountMinor: 81900, createdAt: "2026-08-25T10:00:00.000Z" }] }), 201),
    });
    render(<BillSettleView orderId={ORDER_ID} />);

    const panel = await screen.findByTestId("bill-finalised-panel");
    expect(panel.textContent).toContain("Paid");
    expect(screen.getByTestId("paid-total").textContent).toBe("₹819.00");
    expect(screen.getByTestId("paid-back-to-tables").getAttribute("href")).toBe("/pos/table-map");
    expect(screen.getByTestId("paid-print-receipt")).toBeTruthy();
    expect(screen.getByTestId("paid-refund-link").getAttribute("href")).toBe(`/pos/orders/refund?orderId=${ORDER_ID}&billId=bill-1`);
    expect(screen.queryByTestId("tender-keypad")).toBeNull();
    expect(screen.queryByTestId("finalize-bill")).toBeNull();
    expect(screen.queryByTestId("bill-add-discount")).toBeNull();
  });
});

describe("BillSettleView - card terminal (issue #188)", () => {
  const pending: PaymentIntentView = {
    id: "pi-1",
    billId: "bill-1",
    shareGuestId: null,
    rail: "card_terminal",
    provider: "simulated",
    amountMinor: 81900,
    currency: "INR",
    status: "pending",
    failureReason: null,
    providerRef: null,
    client: { simulated: true },
    createdAt: "2026-09-09T10:00:00.000Z",
    expiresAt: "2099-01-01T00:00:00.000Z",
    succeededAt: null,
    tenderId: null,
  };
  const capturedTender = { id: "tender-t1", method: "card_terminal" as const, amountMinor: 81900, paymentIntentId: "pi-1", riskAcknowledged: false, createdAt: "2026-09-09T10:00:30.000Z" };

  it("sends what is still due to the card terminal; once it approves the bill closes itself with no cashier tender", async () => {
    const fetchMock = stubFetch({
      "POST bills/bill-1/intents": (init) => {
        expect(JSON.parse(String(init?.body))).toMatchObject({ rail: "card_terminal", amountMinor: 81900 });
        return jsonResponse(pending, 201);
      },
      "GET payment-intents/pi-1": () => jsonResponse({ ...pending, status: "succeeded", succeededAt: "2026-09-09T10:00:30.000Z", tenderId: "tender-t1" }),
      "GET bills/bill-1": () => jsonResponse(makeBill({ tenders: [capturedTender] })),
      "POST bills/bill-1/finalize": () => jsonResponse(makeBill({ status: "finalized", billNumber: 7, finalizedAt: "2026-09-09T10:01:00.000Z", tenders: [capturedTender] })),
    });
    render(<BillSettleView orderId={ORDER_ID} />);
    await screen.findByTestId("bill-summary");

    await userEvent.click(screen.getByTestId("tender-method-card_terminal"));
    expect(screen.getByTestId("tender-fill-remaining").textContent).toBe("Send ₹819.00 to card terminal");
    await userEvent.click(screen.getByTestId("tender-fill-remaining"));

    await screen.findByTestId("bill-finalised-panel");
    expect(finalizeCalls(fetchMock)).toHaveLength(1);
    expect(postedTenders(fetchMock)).toEqual([]);
  });

  it("restiq-web#498: a failed bill refresh after approval says the card went through, hides the pay controls, and Retry closes the bill", async () => {
    let billReads = 0;
    const fetchMock = stubFetch({
      "POST bills/bill-1/intents": () => jsonResponse(pending, 201),
      "GET payment-intents/pi-1": () => jsonResponse({ ...pending, status: "succeeded", succeededAt: "2026-09-09T10:00:30.000Z", tenderId: "tender-t1" }),
      "GET bills/bill-1": () => {
        billReads += 1;
        if (billReads === 1) return jsonResponse({ error: { code: "internal", message: "boom" } }, 500);
        return jsonResponse(makeBill({ tenders: [capturedTender] }));
      },
      "POST bills/bill-1/finalize": () => jsonResponse(makeBill({ status: "finalized", billNumber: 7, finalizedAt: "2026-09-09T10:01:00.000Z", tenders: [capturedTender] })),
    });
    render(<BillSettleView orderId={ORDER_ID} />);
    await screen.findByTestId("bill-summary");

    await userEvent.click(screen.getByTestId("tender-method-card_terminal"));
    await userEvent.click(screen.getByTestId("tender-fill-remaining"));

    const retry = await screen.findByTestId("card-approved-refresh-retry");
    const panel = screen.getByTestId("card-approved-refresh");
    expect(panel.getAttribute("role")).toBe("status");
    expect(panel.textContent).toContain("Card approved");
    expect(panel.textContent).toContain("Do not charge the card again.");
    expect(screen.queryByTestId("intent-panel")).toBeNull();
    expect(screen.queryByTestId("tender-method-card_terminal")).toBeNull();
    expect(screen.queryByTestId("finalize-bill")).toBeNull();
    expect(finalizeCalls(fetchMock)).toHaveLength(0);

    await userEvent.click(retry);
    await screen.findByTestId("bill-finalised-panel");
    expect(screen.queryByTestId("card-approved-refresh")).toBeNull();
    expect(finalizeCalls(fetchMock)).toHaveLength(1);
  });

  it("part cash then a card for the rest: one close, posting the cash tender", async () => {
    const rest = { ...pending, amountMinor: 31900 };
    const cardRest = { ...capturedTender, amountMinor: 31900 };
    const fetchMock = stubFetch({
      "POST bills/bill-1/intents": (init) => {
        expect(JSON.parse(String(init?.body)).amountMinor).toBe(31900);
        return jsonResponse(rest, 201);
      },
      "GET payment-intents/pi-1": () => jsonResponse({ ...rest, status: "succeeded", tenderId: "tender-t1" }),
      "GET bills/bill-1": () => jsonResponse(makeBill({ tenders: [cardRest] })),
      "POST bills/bill-1/finalize": () => jsonResponse(makeBill({ status: "finalized", finalizedAt: "2026-09-09T10:01:00.000Z", tenders: [cardRest] })),
    });
    render(<BillSettleView orderId={ORDER_ID} />);
    await screen.findByTestId("bill-summary");

    await userEvent.click(screen.getByTestId("tender-method-cash"));
    await keyAmount("500");
    await userEvent.click(screen.getByTestId("tender-add"));
    expect(finalizeCalls(fetchMock)).toHaveLength(0);

    await userEvent.click(screen.getByTestId("tender-method-card_terminal"));
    expect(screen.getByTestId("tender-fill-remaining").textContent).toBe("Send ₹319.00 to card terminal");
    await userEvent.click(screen.getByTestId("tender-fill-remaining"));

    await screen.findByTestId("bill-finalised-panel");
    expect(finalizeCalls(fetchMock)).toHaveLength(1);
    expect(postedTenders(fetchMock)).toEqual([{ method: "cash", amountMinor: 50000, tenderedMinor: 50000 }]);
  });

  it("brings back a card payment already waiting on the terminal after a reload, with its Cancel (PE-22/CU-13)", async () => {
    stubFetch({ "GET outlets/outlet-1/payment-intents": () => jsonResponse([pending]), "GET payment-intents/pi-1": () => jsonResponse(pending) });
    render(<BillSettleView orderId={ORDER_ID} />);
    const panel = await screen.findByTestId("intent-panel");
    expect(panel.getAttribute("data-phase")).toBe("showing");
    expect(screen.getByTestId("intent-cancel")).toBeTruthy();
    expect(screen.queryByTestId("bill-add-discount")).toBeNull();
  });

  it("#286: brings back a Stripe reader payment still waiting after a reload (it is never in the terminal queue)", async () => {
    const onReader = { ...pending, provider: "stripe", readerId: "rdr-1", readerLabel: "Counter 1" };
    stubFetch({
      "GET bills/bill-1/intents/active": () => jsonResponse({ intent: onReader }),
      "GET outlets/outlet-1/payment-intents": () => jsonResponse([]),
      "GET payment-intents/pi-1": () => jsonResponse(onReader),
    });
    render(<BillSettleView orderId={ORDER_ID} />);
    const panel = await screen.findByTestId("intent-panel");
    expect(panel.getAttribute("data-phase")).toBe("showing");
    expect(screen.getByTestId("intent-cancel")).toBeTruthy();
  });

  // restiq-web#468: the built-in fake terminal (Test-mode tenants only) is a test payment too.
  it("offers Simulate on a waiting payment on the built-in fake terminal, shown straight away on re-open", async () => {
    stubFetch({
      "GET bills/bill-1/intents/active": () => jsonResponse({ intent: pending }),
      "GET payment-intents/pi-1": () => jsonResponse(pending),
    });
    render(<BillSettleView orderId={ORDER_ID} />);
    expect((await screen.findByTestId("intent-panel")).getAttribute("data-phase")).toBe("showing");
    expect(screen.getByTestId("intent-cancel")).toBeTruthy();
    expect(screen.getByTestId("intent-simulate-approve")).toBeTruthy();
  });

  it("shows the server's plain reason when there is no card terminal, and keeps the other ways to pay with none chosen (PE-22)", async () => {
    const message = "No card terminal is set up for this till. Take the card on your own machine and record it as External, or choose Cash or UPI.";
    stubFetch({ "POST bills/bill-1/intents": () => jsonResponse({ error: { code: "no_terminal", message } }, 409) });
    render(<BillSettleView orderId={ORDER_ID} />);
    await screen.findByTestId("bill-summary");
    await userEvent.click(screen.getByTestId("tender-method-card_terminal"));
    await userEvent.click(screen.getByTestId("tender-fill-remaining"));

    await waitFor(() => expect(screen.getByTestId("intent-error").textContent).toBe(message));
    expect(screen.queryByTestId("intent-panel")).toBeNull();
    // Issue #407: no terminal for this till - stop offering it; restiq-web#469: nothing chosen in its place.
    expect(screen.queryByTestId("tender-method-card_terminal")).toBeNull();
    expect(screen.getByTestId("tender-method-cash").getAttribute("aria-pressed")).toBe("false");
    expect(screen.queryByTestId("tender-fill-remaining")).toBeNull();
  });

  it("keeps Card hidden for the rest of the session once the till is known to have none (issue #407)", async () => {
    stubFetch({ "POST bills/bill-1/intents": () => jsonResponse({ error: { code: "no_terminal", message: "No card terminal is set up for this till." } }, 409) });
    const first = render(<BillSettleView orderId={ORDER_ID} />);
    await screen.findByTestId("bill-summary");
    await userEvent.click(screen.getByTestId("tender-method-card_terminal"));
    await userEvent.click(screen.getByTestId("tender-fill-remaining"));
    await waitFor(() => expect(screen.queryByTestId("tender-method-card_terminal")).toBeNull());
    first.unmount();

    render(<BillSettleView orderId={ORDER_ID} />);
    await screen.findByTestId("bill-summary");
    expect(screen.queryByTestId("tender-method-card_terminal")).toBeNull();
    expect(screen.getByTestId("tender-method-external")).toBeTruthy();
  });

  it("does not close while the terminal is waiting, and a declined card offers a retry with the bill untouched", async () => {
    const partial = { ...pending, amountMinor: 50000 };
    const fetchMock = stubFetch({
      "POST bills/bill-1/intents": (init) => {
        expect(JSON.parse(String(init?.body)).amountMinor).toBe(50000);
        return jsonResponse(partial, 201);
      },
      "GET payment-intents/pi-1": () => jsonResponse({ ...partial, status: "failed", failureReason: "declined" }),
    });
    render(<BillSettleView orderId={ORDER_ID} />);
    await screen.findByTestId("bill-summary");

    await userEvent.click(screen.getByTestId("tender-method-card_terminal"));
    await keyAmount("500");
    expect(screen.getByTestId("tender-send-terminal").textContent).toBe("Send ₹500.00 to card terminal");
    await userEvent.click(screen.getByTestId("tender-send-terminal"));

    const panel = await screen.findByTestId("intent-panel");
    expect(screen.getByTestId("intent-amount").textContent).toBe("₹500.00");
    await waitFor(() => expect(panel.getAttribute("data-phase")).toBe("retry"));
    expect(screen.getByTestId("intent-status").textContent).toContain("declined");
    // restiq-web#569: a decline is not one of the outcomes the till can promise "not charged" for.
    expect(screen.getByTestId("intent-status").textContent).not.toContain("not charged");
    expect(screen.queryByTestId("finalize-bill")).toBeNull();
    expect(finalizeCalls(fetchMock)).toHaveLength(0);

    await userEvent.click(screen.getByTestId("intent-retry"));
    expect(screen.getByTestId("tender-remaining").textContent).toBe("₹819.00");
    expect(screen.queryByTestId("tender-captured-list")).toBeNull();
  });
});

describe("BillSettleView - Stripe card readers (restiq-web#429)", () => {
  const readerIntent: PaymentIntentView = {
    id: "pi-s1",
    billId: "bill-1",
    shareGuestId: null,
    rail: "card_terminal",
    provider: "stripe",
    amountMinor: 81900,
    currency: "INR",
    status: "pending",
    failureReason: null,
    providerRef: "pi_123",
    client: {},
    createdAt: "2026-11-13T10:00:00.000Z",
    expiresAt: "2099-01-01T00:00:00.000Z",
    succeededAt: null,
    tenderId: null,
    readerId: "rdr-front",
    readerLabel: "Front counter",
  };
  const front = { id: "rdr-front", outletId: "outlet-1", outletName: "Main", label: "Front counter", deviceType: "stripe_s700", serialNumber: "S1", status: "online", simulated: true };
  const bar = { ...front, id: "rdr-bar", label: "Bar", serialNumber: "S2" };
  const patio = { ...front, id: "rdr-patio", label: "Patio", serialNumber: "S3", status: "offline" };

  it("auto-picks a single reader, names it on the button, sends its id, waits on it, and closes the bill when it approves", async () => {
    let polls = 0;
    const captured = { id: "tender-s1", method: "card_terminal" as const, amountMinor: 81900, paymentIntentId: "pi-s1", riskAcknowledged: false, createdAt: "2026-11-13T10:00:30.000Z" };
    const fetchMock = stubFetch({
      "GET outlets/outlet-1/card-readers": () => jsonResponse({ readers: [front] }),
      "POST bills/bill-1/intents": (init) => {
        expect(JSON.parse(String(init?.body))).toMatchObject({ rail: "card_terminal", amountMinor: 81900, readerId: "rdr-front" });
        return jsonResponse(readerIntent, 201);
      },
      "GET payment-intents/pi-s1": () => {
        polls += 1;
        return jsonResponse(polls < 2 ? readerIntent : { ...readerIntent, status: "succeeded", tenderId: "tender-s1" });
      },
      "GET bills/bill-1": () => jsonResponse(makeBill({ tenders: [captured] })),
      "POST bills/bill-1/finalize": () => jsonResponse(makeBill({ status: "finalized", finalizedAt: "2026-11-13T10:01:00.000Z", tenders: [captured] })),
    });
    render(<BillSettleView orderId={ORDER_ID} />);
    await screen.findByTestId("bill-summary");

    await userEvent.click(screen.getByTestId("tender-method-card_terminal"));
    expect((await screen.findByTestId("tender-reader-single")).textContent).toContain("Front counter");
    expect(screen.getByTestId("tender-fill-remaining").textContent).toBe("Send ₹819.00 to Front counter");
    await userEvent.click(screen.getByTestId("tender-fill-remaining"));

    expect((await screen.findByTestId("intent-reader-waiting")).textContent).toBe("Tap, insert or swipe on Front counter");
    expect(screen.getByTestId("intent-amount").textContent).toBe("₹819.00");
    expect(screen.getByTestId("intent-cancel")).toBeTruthy();

    await screen.findByTestId("bill-finalised-panel", {}, { timeout: 4000 });
    expect(finalizeCalls(fetchMock)).toHaveLength(1);
  });

  it("offers a picker with several readers, shows an offline one as unavailable, and sends the chosen one", async () => {
    stubFetch({
      "GET outlets/outlet-1/card-readers": () => jsonResponse({ readers: [front, bar, patio] }),
      "POST bills/bill-1/intents": (init) => {
        expect(JSON.parse(String(init?.body)).readerId).toBe("rdr-bar");
        return jsonResponse({ ...readerIntent, readerId: "rdr-bar", readerLabel: "Bar" }, 201);
      },
      "GET payment-intents/pi-s1": () => jsonResponse({ ...readerIntent, readerId: "rdr-bar", readerLabel: "Bar" }),
    });
    render(<BillSettleView orderId={ORDER_ID} />);
    await screen.findByTestId("bill-summary");
    await userEvent.click(screen.getByTestId("tender-method-card_terminal"));

    expect((await screen.findByTestId("tender-reader-rdr-front")).getAttribute("aria-pressed")).toBe("true");
    const offline = screen.getByTestId("tender-reader-rdr-patio");
    expect(offline.hasAttribute("disabled")).toBe(true);
    expect(offline.textContent).toContain("offline");

    await userEvent.click(screen.getByTestId("tender-reader-rdr-bar"));
    expect(screen.getByTestId("tender-reader-rdr-bar").getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByTestId("tender-fill-remaining").textContent).toBe("Send ₹819.00 to Bar");
    await userEvent.click(screen.getByTestId("tender-fill-remaining"));
    expect((await screen.findByTestId("intent-reader-waiting")).textContent).toBe("Tap, insert or swipe on Bar");
  });

  it("can't pick a reader that is already taking another payment - it shows In use (restiq-web#469)", async () => {
    stubFetch({ "GET outlets/outlet-1/card-readers": () => jsonResponse({ readers: [{ ...front, busy: true }, bar] }) });
    render(<BillSettleView orderId={ORDER_ID} />);
    await screen.findByTestId("bill-summary");
    await userEvent.click(screen.getByTestId("tender-method-card_terminal"));

    const inUse = await screen.findByTestId("tender-reader-rdr-front");
    expect(inUse.hasAttribute("disabled")).toBe(true);
    expect(inUse.textContent).toContain("In use");
    expect(screen.getByTestId("tender-reader-rdr-bar").getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByTestId("tender-fill-remaining").textContent).toBe("Send ₹819.00 to Bar");
  });

  it("can't send when the only reader is offline", async () => {
    stubFetch({ "GET outlets/outlet-1/card-readers": () => jsonResponse({ readers: [patio] }) });
    render(<BillSettleView orderId={ORDER_ID} />);
    await screen.findByTestId("bill-summary");
    await userEvent.click(screen.getByTestId("tender-method-card_terminal"));
    expect((await screen.findByTestId("tender-reader-single")).textContent).toContain("offline");
    expect(screen.getByTestId("tender-fill-remaining").hasAttribute("disabled")).toBe(true);
  });

  it("simulates a decline in sandbox, shows Stripe's reason, and Retry re-sends the same amount", async () => {
    const declined = { ...readerIntent, status: "failed" as const, failureReason: "Your card was declined." };
    let created = 0;
    let declinedYet = false;
    stubFetch({
      "GET outlets/outlet-1/card-readers": () => jsonResponse({ readers: [front] }),
      "POST bills/bill-1/intents": (init) => {
        created += 1;
        expect(JSON.parse(String(init?.body))).toMatchObject({ amountMinor: 81900, readerId: "rdr-front" });
        return jsonResponse(created === 1 ? readerIntent : { ...readerIntent, id: "pi-s2" }, 201);
      },
      "GET payment-intents/pi-s1": () => jsonResponse(declinedYet ? declined : readerIntent),
      "GET payment-intents/pi-s2": () => jsonResponse({ ...readerIntent, id: "pi-s2" }),
      "POST payment-intents/pi-s1/simulate": (init) => {
        expect(JSON.parse(String(init?.body))).toEqual({ outcome: "failure" });
        declinedYet = true;
        return jsonResponse(declined);
      },
    });
    render(<BillSettleView orderId={ORDER_ID} />);
    await screen.findByTestId("bill-summary");
    await userEvent.click(screen.getByTestId("tender-method-card_terminal"));
    await screen.findByTestId("tender-reader-single");
    await userEvent.click(screen.getByTestId("tender-fill-remaining"));

    await userEvent.click(await screen.findByTestId("intent-simulate-decline"));
    expect((await screen.findByTestId("intent-failure-reason")).textContent).toBe("Your card was declined.");
    expect(screen.getByTestId("intent-retry").textContent).toBe("Use another method");

    await userEvent.click(screen.getByTestId("intent-reader-retry"));
    await waitFor(() => expect(created).toBe(2));
    await screen.findByTestId("intent-reader-waiting");
  });

  // restiq-web#468: a send before the reader list lands went to no reader (400 reader_required).
  it("waits for the reader list before a card send, then sends to the default reader", async () => {
    let landReaders: (response: Response) => void = () => undefined;
    const fetchMock = stubFetch({
      "GET outlets/outlet-1/card-readers": () => new Promise<Response>((resolve) => (landReaders = resolve)),
      "POST bills/bill-1/intents": () => jsonResponse(readerIntent, 201),
      "GET payment-intents/pi-s1": () => jsonResponse(readerIntent),
    });
    render(<BillSettleView orderId={ORDER_ID} />);
    await screen.findByTestId("bill-summary");
    await userEvent.click(screen.getByTestId("tender-method-card_terminal"));

    const send = screen.getByTestId("tender-fill-remaining");
    expect(send.textContent).toBe("Finding card readers…");
    expect(send.hasAttribute("disabled")).toBe(true);
    await userEvent.click(send);
    const intentPosts = () => fetchMock.mock.calls.filter(([input, init]) => String(input).endsWith("bills/bill-1/intents") && init?.method === "POST");
    expect(intentPosts()).toHaveLength(0);

    landReaders(jsonResponse({ readers: [front] }));
    await waitFor(() => expect(screen.getByTestId("tender-fill-remaining").textContent).toBe("Send ₹819.00 to Front counter"));
    await userEvent.click(screen.getByTestId("tender-fill-remaining"));
    await screen.findByTestId("intent-reader-waiting");
    expect(intentPosts()).toHaveLength(1);
    expect(JSON.parse(String(intentPosts()[0]?.[1]?.body))).toMatchObject({ readerId: "rdr-front" });
  });

  it("a failed reader list keeps the simulated terminal (restiq-web#468)", async () => {
    stubFetch({ "GET outlets/outlet-1/card-readers": () => jsonResponse({ error: { code: "boom", message: "down" } }, 500) });
    render(<BillSettleView orderId={ORDER_ID} />);
    await screen.findByTestId("bill-summary");
    await userEvent.click(screen.getByTestId("tender-method-card_terminal"));
    await waitFor(() => expect(screen.getByTestId("tender-fill-remaining").textContent).toBe("Send ₹819.00 to card terminal"));
    expect(screen.getByTestId("tender-fill-remaining").hasAttribute("disabled")).toBe(false);
  });

  // restiq-web#468: Simulate is for test payments only - never on a real reader.
  it("never offers Simulate on a real (non-simulated) reader", async () => {
    stubFetch({
      "GET outlets/outlet-1/card-readers": () => jsonResponse({ readers: [{ ...front, simulated: false }] }),
      "POST bills/bill-1/intents": () => jsonResponse(readerIntent, 201),
      "GET payment-intents/pi-s1": () => jsonResponse(readerIntent),
    });
    render(<BillSettleView orderId={ORDER_ID} />);
    await screen.findByTestId("bill-summary");
    await userEvent.click(screen.getByTestId("tender-method-card_terminal"));
    await screen.findByTestId("tender-reader-single");
    await userEvent.click(screen.getByTestId("tender-fill-remaining"));

    await screen.findByTestId("intent-reader-waiting");
    expect(screen.queryByTestId("intent-simulate-approve")).toBeNull();
    expect(screen.queryByTestId("intent-simulate-decline")).toBeNull();
  });

  it("hides the simulate buttons after a 404 (live key)", async () => {
    stubFetch({
      "GET outlets/outlet-1/card-readers": () => jsonResponse({ readers: [front] }),
      "POST bills/bill-1/intents": () => jsonResponse(readerIntent, 201),
      "GET payment-intents/pi-s1": () => jsonResponse(readerIntent),
      "POST payment-intents/pi-s1/simulate": () => jsonResponse({ error: { code: "not_found", message: "Not found" } }, 404),
    });
    render(<BillSettleView orderId={ORDER_ID} />);
    await screen.findByTestId("bill-summary");
    await userEvent.click(screen.getByTestId("tender-method-card_terminal"));
    await screen.findByTestId("tender-reader-single");
    await userEvent.click(screen.getByTestId("tender-fill-remaining"));

    await userEvent.click(await screen.findByTestId("intent-simulate-approve"));
    await waitFor(() => expect(screen.queryByTestId("intent-simulate-approve")).toBeNull());
    expect(screen.queryByTestId("intent-error")).toBeNull();
    expect(screen.getByTestId("intent-reader-waiting")).toBeTruthy();
  });

  it("Cancel on a reader intent calls the existing cancel", async () => {
    const fetchMock = stubFetch({
      "GET outlets/outlet-1/card-readers": () => jsonResponse({ readers: [front] }),
      "POST bills/bill-1/intents": () => jsonResponse(readerIntent, 201),
      "GET payment-intents/pi-s1": () => jsonResponse(readerIntent),
      "POST payment-intents/pi-s1/cancel": () => jsonResponse({ ...readerIntent, status: "cancelled" }),
    });
    render(<BillSettleView orderId={ORDER_ID} />);
    await screen.findByTestId("bill-summary");
    await userEvent.click(screen.getByTestId("tender-method-card_terminal"));
    await screen.findByTestId("tender-reader-single");
    await userEvent.click(screen.getByTestId("tender-fill-remaining"));
    await userEvent.click(await screen.findByTestId("intent-cancel"));

    await waitFor(() => expect(screen.getByTestId("intent-panel").getAttribute("data-phase")).toBe("retry"));
    expect(fetchMock.mock.calls.some(([input, init]) => String(input).includes("payment-intents/pi-s1/cancel") && init?.method === "POST")).toBe(true);
    // restiq-web#569: the cashier is told plainly that no money was taken.
    expect(screen.getByTestId("intent-status").textContent).toBe("Cancelled. The card was not charged - you can try again.");
  });

  it("a reader timeout says the card was not charged (restiq-web#569)", async () => {
    stubFetch({
      "GET outlets/outlet-1/card-readers": () => jsonResponse({ readers: [front] }),
      "POST bills/bill-1/intents": () => jsonResponse(readerIntent, 201),
      "GET payment-intents/pi-s1": () => jsonResponse({ ...readerIntent, status: "expired" }),
    });
    render(<BillSettleView orderId={ORDER_ID} />);
    await screen.findByTestId("bill-summary");
    await userEvent.click(screen.getByTestId("tender-method-card_terminal"));
    await screen.findByTestId("tender-reader-single");
    await userEvent.click(screen.getByTestId("tender-fill-remaining"));

    await waitFor(() => expect(screen.getByTestId("intent-panel").getAttribute("data-phase")).toBe("retry"));
    expect(screen.getByTestId("intent-status").textContent).toBe("Timed out. The card was not charged - you can try again.");
  });
});

describe("BillSettleView - a guest paying on their phone holds the bill (restiq-backend#340)", () => {
  const STARTED = "2026-12-23T08:12:00.000Z";
  const HOLD = { id: "guest-pi", guestName: "Priya", amountMinor: 81900, startedAt: STARTED };
  const PENDING = () => jsonResponse({ error: { code: "payment_pending", message: "A guest is paying by card on their phone" } }, 409);

  async function approveCancel() {
    await userEvent.click(screen.getByTestId("guest-payment-cancel-guest-pi"));
    const dialog = await screen.findByTestId("manager-pin-dialog");
    expect(screen.getByTestId("manager-pin-summary").textContent).toContain("₹819.00");
    for (const digit of "1234") await userEvent.click(within(dialog).getByTestId(`manager-pin-dialog-digit-${digit}`));
    await userEvent.selectOptions(within(dialog).getByTestId("manager-pin-dialog-reason-select"), "guest-left");
    await userEvent.click(within(dialog).getByTestId("manager-pin-dialog-confirm"));
  }

  it("a refused close says who is paying and since when; a manager cancels it and the same tenders close the bill", async () => {
    let held = false;
    let cancelled = false;
    const fetchMock = stubFetch({
      "GET bills/bill-1/intents/active": () => jsonResponse({ intent: null, guestPayments: held && !cancelled ? [HOLD] : [] }),
      "GET bills/bill-1": () => jsonResponse(makeBill()),
      "POST bills/bill-1/finalize": (init) => {
        held = true;
        return cancelled ? finalizeEcho()(init) : PENDING();
      },
      "POST payment-intents/guest-pi/cancel-guest-payment": () => {
        cancelled = true;
        return jsonResponse({ id: "guest-pi", status: "cancelled" });
      },
    });
    render(<BillSettleView orderId={ORDER_ID} />);
    await screen.findByTestId("bill-summary");
    expect(screen.queryByTestId("guest-payment-notice")).toBeNull();
    await userEvent.click(screen.getByTestId("tender-method-cash"));
    await userEvent.click(screen.getByTestId("tender-fill-remaining"));

    const time = new Date(STARTED).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });
    expect((await screen.findByTestId("guest-payment-guest-pi")).textContent).toContain(`Priya is paying ₹819.00 by card on their phone (started ${time})`);
    expect(screen.queryByTestId("finalize-error")).toBeNull();

    await approveCancel();
    await waitFor(() => expect(screen.queryByTestId("guest-payment-notice")).toBeNull());
    const call = fetchMock.mock.calls.find(([input]) => String(input).endsWith("/cancel-guest-payment"));
    expect(JSON.parse(String(call?.[1]?.body))).toEqual({ managerPin: "1234", reason: "Guest left without paying on the phone" });

    await userEvent.click(await screen.findByTestId("finalize-bill"));
    await screen.findByTestId("bill-finalised-panel");
    expect(postedTenders(fetchMock, 1)).toEqual([{ method: "cash", amountMinor: 81900, tenderedMinor: 81900 }]);
  });

  it("the card had already gone through: the bill is re-read and shows paid", async () => {
    let settled = false;
    stubFetch({
      "GET bills/bill-1/intents/active": () => jsonResponse({ intent: null, guestPayments: settled ? [] : [HOLD] }),
      "GET bills/bill-1": () => jsonResponse(makeBill({ status: "finalized", finalizedAt: "2026-12-23T08:20:00.000Z" })),
      "POST payment-intents/guest-pi/cancel-guest-payment": () => {
        settled = true;
        return jsonResponse({ error: { code: "already_succeeded", message: "The card payment had already gone through, so it was not cancelled" } }, 409);
      },
    });
    render(<BillSettleView orderId={ORDER_ID} />);
    await screen.findByTestId("guest-payment-notice");
    await approveCancel();
    await screen.findByTestId("bill-finalised-panel");
  });

  it("Stripe unreachable: the dialog says nothing changed and the bill stays held", async () => {
    stubFetch({
      "GET bills/bill-1/intents/active": () => jsonResponse({ intent: null, guestPayments: [{ ...HOLD, guestName: null }] }),
      "POST payment-intents/guest-pi/cancel-guest-payment": () => jsonResponse({ error: { code: "cancel_failed", message: "Stripe could not be reached. Nothing was changed - try again in a moment." } }, 502),
    });
    render(<BillSettleView orderId={ORDER_ID} />);
    expect((await screen.findByTestId("guest-payment-guest-pi")).textContent).toContain("A guest is paying");
    await approveCancel();
    expect((await screen.findByTestId("manager-pin-dialog-error")).textContent).toContain("Nothing was changed");
    expect(screen.getByTestId("guest-payment-notice")).toBeTruthy();
  });

  it("a guest who finishes paying on their own clears the notice and updates the bill", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      let paid = false;
      stubFetch({
        "GET bills/bill-1/intents/active": () => jsonResponse({ intent: null, guestPayments: paid ? [] : [HOLD] }),
        "GET bills/bill-1": () => jsonResponse(makeBill({ status: "finalized", finalizedAt: "2026-12-23T08:20:00.000Z" })),
      });
      render(<BillSettleView orderId={ORDER_ID} />);
      await screen.findByTestId("guest-payment-notice");
      paid = true;
      await vi.advanceTimersByTimeAsync(5_000);
      await screen.findByTestId("bill-finalised-panel");
    } finally {
      vi.useRealTimers();
    }
  });
});
