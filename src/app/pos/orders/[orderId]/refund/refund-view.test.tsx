// Component tests for the real P10 refund & adjustments screen, reconciled
// (restiq-web#98) against the real, merged restiq-backend `src/pos/bills/*`
// contract - every stubbed route/shape below is the real one (bills.dtos.ts/
// bills.controller.ts, read directly), not a self-authored guess.
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { RefundView } from "./refund-view";
import type { BillView } from "../settle/bill-state";
import type { PosMenuView, RawOrder } from "../order-taking-state";

const ORDER_ID = "order-1042";
const BILL_ID = "bill-1";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

const MENU: PosMenuView = {
  currency: "INR",
  categories: [{ id: "cat-mains", name: "Mains", sortOrder: 0 }],
  items: [
    { id: "item-butter-naan", categoryId: "cat-mains", name: "Butter Naan", shortName: "Naan", available: true, priceMinor: 6000, variants: [], modifierGroups: [] },
    { id: "item-paneer-tikka", categoryId: "cat-mains", name: "Paneer Tikka", shortName: "Paneer", available: true, priceMinor: 32000, variants: [], modifierGroups: [] },
  ],
};

function rawOrder(): RawOrder {
  return {
    id: ORDER_ID,
    tenantId: "tenant-1",
    outletId: "outlet-1",
    tableId: "table-12",
    tableLabel: "T12",
    ownerId: "staff-1",
    status: "closed",
    tokenNumber: null,
    createdAt: "2026-08-24T14:00:00.000Z",
    updatedAt: "2026-08-24T14:22:00.000Z",
    lines: [
      {
        id: "line-naan",
        orderId: ORDER_ID,
        itemId: "item-butter-naan",
        variantId: null,
        quantity: 2,
        unitPriceMinor: 6000,
        seatNumber: null,
        addedByStaffId: "staff-1",
        createdAt: "2026-08-24T14:05:00.000Z",
        modifiers: [],
      },
      {
        id: "line-paneer",
        orderId: ORDER_ID,
        itemId: "item-paneer-tikka",
        variantId: null,
        quantity: 1,
        unitPriceMinor: 32000,
        seatNumber: null,
        addedByStaffId: "staff-1",
        createdAt: "2026-08-24T14:06:00.000Z",
        modifiers: [],
      },
    ],
  };
}

function makeFinalizedBill(overrides: Partial<BillView> = {}): BillView {
  return {
    id: BILL_ID,
    orderId: ORDER_ID,
    billNumber: 482,
    status: "finalized",
    subtotalMinor: 72000,
    taxMinor: 3600,
    discountMinor: null,
    discountReason: null,
    totalMinor: 75600,
    createdAt: "2026-08-24T14:10:00.000Z",
    finalizedAt: "2026-08-24T14:22:00.000Z",
    tenders: [
      { id: "tender-1", method: "cash", amountMinor: 50000, createdAt: "2026-08-24T14:22:00.000Z" },
      { id: "tender-2", method: "upi_manual", amountMinor: 25600, createdAt: "2026-08-24T14:22:00.000Z" },
    ],
    ...overrides,
  };
}

let bill: BillView;
type RefundBody = { lines?: { orderLineId: string; quantity: number }[]; amountMinor?: number; reason: string; managerPin: string; method?: string };
let refundRequests: RefundBody[];

// creditNotes: what earlier refunds already gave back (the invoice's list, restiq-web#474); overRefund: the server refuses the amount.
function stubFetch(options: { rejectPin?: string; creditNotes?: { amountMinor: number }[]; overRefund?: boolean; testMode?: boolean } = {}) {
  refundRequests = [];
  const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? "GET";
    const key = `${method} ${url.replace(/^.*\/pos\/api\//, "")}`;

    if (key === "GET menu") return Promise.resolve(jsonResponse(MENU));
    if (key === "GET tenant") return Promise.resolve(jsonResponse({ testMode: options.testMode ?? false }));
    if (key === `GET orders/${ORDER_ID}`) return Promise.resolve(jsonResponse(rawOrder()));
    if (key === `GET bills/${BILL_ID}`) return Promise.resolve(jsonResponse(bill));
    if (key === `GET bills/${BILL_ID}/invoice`) return Promise.resolve(jsonResponse({ creditNotes: options.creditNotes ?? [] }));

    if (key === `POST bills/${BILL_ID}/refund`) {
      const body = JSON.parse(String(init?.body)) as RefundBody;
      refundRequests.push(body);

      if (options.rejectPin && body.managerPin === options.rejectPin) {
        return Promise.resolve(jsonResponse({ error: { code: "invalid_pin", message: "Incorrect manager PIN." } }, 401));
      }
      if (options.overRefund) {
        return Promise.resolve(jsonResponse({ error: { code: "over_refund", message: "Only ₹56.00 is left to refund on this bill." } }, 400));
      }
      if (body.amountMinor !== undefined) {
        const taxMinor = Math.floor((body.amountMinor * bill.taxMinor) / bill.totalMinor);
        return Promise.resolve(
          jsonResponse(
            {
              id: "credit-note-2",
              originalBillId: bill.id,
              reason: body.reason,
              approvedByStaffId: "manager-1",
              createdByStaffId: "staff-1",
              subtotalMinor: body.amountMinor - taxMinor,
              taxMinor,
              totalMinor: body.amountMinor,
              method: body.method ?? null,
              createdAt: "2026-08-25T10:00:00.000Z",
              lines: [],
            },
            201,
          ),
        );
      }

      const order = rawOrder();
      const lines = body.lines ?? [];
      const subtotalMinor = lines.reduce((sum, l) => {
        const line = order.lines.find((candidate) => candidate.id === l.orderLineId)!;
        return sum + line.unitPriceMinor * l.quantity;
      }, 0);
      const taxMinor = Math.round(subtotalMinor * 0.05);
      return Promise.resolve(
        jsonResponse(
          {
            id: "credit-note-1",
            originalBillId: bill.id,
            reason: body.reason,
            approvedByStaffId: "manager-1",
            createdByStaffId: "staff-1",
            subtotalMinor,
            taxMinor,
            totalMinor: subtotalMinor + taxMinor,
            method: body.method ?? null,
            createdAt: "2026-08-25T10:00:00.000Z",
            lines: lines.map((l) => {
              const line = order.lines.find((candidate) => candidate.id === l.orderLineId)!;
              return { id: `cn-${l.orderLineId}`, orderLineId: l.orderLineId, quantity: l.quantity, unitPriceMinor: line.unitPriceMinor, amountMinor: line.unitPriceMinor * l.quantity };
            }),
          },
          201,
        ),
      );
    }

    return Promise.resolve(jsonResponse({ error: { code: "not_found", message: `unhandled ${key}` } }, 404));
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("RefundView - no bill id", () => {
  it("directs back to Settle instead of guessing at a bill id", async () => {
    stubFetch();
    render(<RefundView orderId={ORDER_ID} billId={null} />);
    expect(await screen.findByTestId("refund-no-bill")).toBeTruthy();
  });
});

describe("RefundView - back link (restiq-web#470)", () => {
  it("goes back to the bill by default and to Payments when opened from there", async () => {
    bill = makeFinalizedBill();
    stubFetch();
    const { unmount } = render(<RefundView orderId={ORDER_ID} billId={BILL_ID} />);
    const back = await screen.findByTestId("back-to-bill");
    expect(back.getAttribute("href")).toBe(`/pos/orders/settle?orderId=${ORDER_ID}`);
    expect(back.textContent).toContain("Back to bill");
    unmount();
    render(<RefundView orderId={ORDER_ID} billId={BILL_ID} fromPayments />);
    const fromPayments = await screen.findByTestId("back-to-bill");
    expect(fromPayments.getAttribute("href")).toBe("/pos/payments");
    expect(fromPayments.textContent).toContain("Back to payments");
  });
});

describe("RefundView - selecting items to refund", () => {
  it("computes the correct partial refund amount as items/quantities are selected", async () => {
    bill = makeFinalizedBill();
    stubFetch();
    render(<RefundView orderId={ORDER_ID} billId={BILL_ID} />);

    await screen.findByTestId("refund-config-panel");
    expect(screen.getByTestId("refund-total-value").textContent).toBe("₹0.00");

    await userEvent.click(screen.getByTestId("refund-line-select-line-naan"));
    // Selecting defaults to the line's full original quantity (2 x Rs60 = Rs120, +5% tax = Rs126).
    expect(screen.getByTestId("refund-line-qty-line-naan").textContent).toBe("2");
    expect(screen.getByTestId("refund-total-value").textContent).toBe("₹126.00");

    // Reduce to a partial quantity of 1: Rs60 subtotal, Rs3 tax, Rs63 total.
    await userEvent.click(screen.getByTestId("refund-line-decrement-line-naan"));
    expect(screen.getByTestId("refund-line-qty-line-naan").textContent).toBe("1");
    expect(screen.getByTestId("refund-total-value").textContent).toBe("₹63.00");

    // Adding the second item on top: +Rs320 subtotal, +5% tax = +Rs336, running total Rs399.
    await userEvent.click(screen.getByTestId("refund-line-select-line-paneer"));
    expect(screen.getByTestId("refund-total-value").textContent).toBe("₹399.00");
  });

  it("toggles a line when its row text is tapped, not just the small checkbox (restiq-web#507)", async () => {
    bill = makeFinalizedBill();
    stubFetch();
    render(<RefundView orderId={ORDER_ID} billId={BILL_ID} />);

    await screen.findByTestId("refund-config-panel");
    const row = screen.getByTestId("refund-line-line-naan");
    const checkbox = screen.getByTestId("refund-line-select-line-naan") as HTMLInputElement;
    expect(checkbox.checked).toBe(false);

    await userEvent.click(within(row).getByText(/each$/));
    expect(checkbox.checked).toBe(true);
    await userEvent.click(within(row).getByText(/each$/));
    expect(checkbox.checked).toBe(false);
  });

  it("only shows the original bill (never mutated) and the finalized bill's own totals throughout selection", async () => {
    bill = makeFinalizedBill();
    stubFetch();
    render(<RefundView orderId={ORDER_ID} billId={BILL_ID} />);

    await screen.findByTestId("bill-summary");
    expect(screen.getByTestId("bill-status").textContent).toBe("Paid");
    expect(screen.getByTestId("bill-grand-total").textContent).toBe("₹756.00");
    // BillSummary hides its own discount/edit affordance once finalized.
    expect(screen.queryByTestId("bill-add-discount")).toBeNull();

    await userEvent.click(screen.getByTestId("refund-line-select-line-naan"));
    // Selecting a refund line never changes the original invoice's own totals.
    expect(screen.getByTestId("bill-grand-total").textContent).toBe("₹756.00");
  });
});

describe("RefundView - manager PIN gate", () => {
  it("blocks the refund until the manager PIN dialog approves it", async () => {
    bill = makeFinalizedBill();
    const fetchMock = stubFetch();
    render(<RefundView orderId={ORDER_ID} billId={BILL_ID} />);

    await screen.findByTestId("refund-config-panel");
    await userEvent.click(screen.getByTestId("refund-line-select-line-naan"));
    await userEvent.click(screen.getByTestId("process-refund"));

    const dialog = await screen.findByTestId("manager-pin-dialog");
    expect(within(dialog).getByTestId("manager-pin-dialog-title").textContent).toContain("Refund");
    // restiq-web#500: the manager sees the amount and where it goes, not just "Refund".
    expect(within(dialog).getByTestId("manager-pin-summary").textContent).toBe(`Refund ${screen.getByTestId("refund-total-value").textContent} to Cash`);

    // No refund call has been made yet - the dialog only collects PIN + reason so far.
    expect(fetchMock.mock.calls.filter(([, init]) => init?.method === "POST").length).toBe(0);
    expect(within(dialog).getByTestId("manager-pin-dialog-confirm")).toHaveProperty("disabled", true);

    await userEvent.click(within(dialog).getByTestId("manager-pin-dialog-digit-1"));
    await userEvent.click(within(dialog).getByTestId("manager-pin-dialog-digit-2"));
    await userEvent.click(within(dialog).getByTestId("manager-pin-dialog-digit-3"));
    await userEvent.click(within(dialog).getByTestId("manager-pin-dialog-digit-4"));
    // PIN alone still isn't enough - a reason code is mandatory too.
    expect(within(dialog).getByTestId("manager-pin-dialog-confirm")).toHaveProperty("disabled", true);

    await userEvent.selectOptions(within(dialog).getByTestId("manager-pin-dialog-reason-select"), "customer-complaint");
    expect(within(dialog).getByTestId("manager-pin-dialog-confirm")).toHaveProperty("disabled", false);

    await userEvent.click(within(dialog).getByTestId("manager-pin-dialog-confirm"));

    await waitFor(() => expect(screen.queryByTestId("manager-pin-dialog")).toBeNull());
    expect(refundRequests).toHaveLength(1);
    // Defaults to how the bill was mostly paid - cash here (restiq-web#353).
    expect(refundRequests[0]).toMatchObject({ reason: "Customer complaint", managerPin: "1234", method: "cash" });
  });

  it("keeps a rejected PIN from proceeding - the refund never lands and the config panel stays put", async () => {
    bill = makeFinalizedBill();
    stubFetch({ rejectPin: "0000" });
    render(<RefundView orderId={ORDER_ID} billId={BILL_ID} />);

    await screen.findByTestId("refund-config-panel");
    await userEvent.click(screen.getByTestId("refund-line-select-line-naan"));
    await userEvent.click(screen.getByTestId("process-refund"));

    const dialog = await screen.findByTestId("manager-pin-dialog");
    for (const digit of "0000") {
      await userEvent.click(within(dialog).getByTestId(`manager-pin-dialog-digit-${digit}`));
    }
    await userEvent.selectOptions(within(dialog).getByTestId("manager-pin-dialog-reason-select"), "customer-complaint");
    await userEvent.click(within(dialog).getByTestId("manager-pin-dialog-confirm"));

    await screen.findByTestId("manager-pin-dialog-error");
    // The dialog stays open with the error surfaced, no credit note was issued.
    expect(screen.getByTestId("manager-pin-dialog")).toBeTruthy();
    expect(screen.queryByTestId("credit-note-result")).toBeNull();
    expect(screen.getByTestId("refund-config-panel")).toBeTruthy();
  });
});

describe("RefundView - successful refund", () => {
  it("shows the resulting credit note and leaves the original bill's display unchanged", async () => {
    bill = makeFinalizedBill();
    const fetchMock = stubFetch();
    render(<RefundView orderId={ORDER_ID} billId={BILL_ID} />);

    await screen.findByTestId("refund-config-panel");
    await userEvent.click(screen.getByTestId("refund-line-select-line-naan"));
    await userEvent.click(screen.getByTestId("process-refund"));

    const dialog = await screen.findByTestId("manager-pin-dialog");
    for (const digit of "1234") {
      await userEvent.click(within(dialog).getByTestId(`manager-pin-dialog-digit-${digit}`));
    }
    await userEvent.selectOptions(within(dialog).getByTestId("manager-pin-dialog-reason-select"), "customer-complaint");
    await userEvent.click(within(dialog).getByTestId("manager-pin-dialog-confirm"));

    await screen.findByTestId("credit-note-result");
    // restiq-web#474: the bill's number and table, never the credit note's or bill's id.
    const heading = screen.getByTestId("credit-note-number").textContent ?? "";
    expect(heading).toContain("#482");
    expect(heading).toContain("Table T12");
    expect(heading).not.toContain("credit-note-1");
    expect(heading).not.toContain(BILL_ID);
    expect(screen.getByTestId("credit-note-total").textContent).toBe("₹126.00");
    // The original, finalized bill is never re-fetched or shown as edited -
    // the read-only invoice view is simply swapped out.
    expect(screen.queryByTestId("bill-summary")).toBeNull();
    // No PUT/PATCH ever touched the bill itself - only the insert-only refund POST.
    const mutatingBillCalls = fetchMock.mock.calls.filter(([input, init]) => {
      const url = String(input);
      return (init?.method === "PATCH" || init?.method === "PUT") && url.includes("/bill");
    });
    expect(mutatingBillCalls).toHaveLength(0);
  });
});

describe("RefundView - refund method (restiq-web#353)", () => {
  async function approveRefund() {
    await userEvent.click(screen.getByTestId("refund-line-select-line-naan"));
    await userEvent.click(screen.getByTestId("process-refund"));
    const dialog = await screen.findByTestId("manager-pin-dialog");
    for (const digit of "1234") {
      await userEvent.click(within(dialog).getByTestId(`manager-pin-dialog-digit-${digit}`));
    }
    await userEvent.selectOptions(within(dialog).getByTestId("manager-pin-dialog-reason-select"), "customer-complaint");
    await userEvent.click(within(dialog).getByTestId("manager-pin-dialog-confirm"));
    await screen.findByTestId("credit-note-result");
  }

  it("defaults to the bill's largest tender and sends its own method", async () => {
    bill = makeFinalizedBill({
      tenders: [
        { id: "tender-1", method: "cash", amountMinor: 10000, createdAt: "2026-08-24T14:22:00.000Z" },
        { id: "tender-2", method: "card_online", amountMinor: 65600, createdAt: "2026-08-24T14:22:00.000Z" },
      ],
    });
    stubFetch();
    render(<RefundView orderId={ORDER_ID} billId={BILL_ID} />);

    await screen.findByTestId("refund-config-panel");
    expect(screen.getByTestId("refund-method-card")).toHaveProperty("checked", true);
    await approveRefund();

    expect(refundRequests[0].method).toBe("card_online");
    expect(screen.getByTestId("credit-note-method").textContent).toBe("Refunded by: Card (online)");
  });

  it("lets the cashier pick another method", async () => {
    bill = makeFinalizedBill();
    stubFetch();
    render(<RefundView orderId={ORDER_ID} billId={BILL_ID} />);

    await screen.findByTestId("refund-config-panel");
    await userEvent.click(screen.getByTestId("refund-method-upi"));
    await approveRefund();

    expect(refundRequests[0].method).toBe("upi_manual");
    expect(screen.getByTestId("credit-note-method").textContent).toBe("Refunded by: UPI");
  });

  it("warns that a live payment refunds real money while the restaurant is in Test mode - only for a refund to the card (restiq-web#594)", async () => {
    bill = makeFinalizedBill({ tenders: [{ id: "tender-1", method: "card_online", amountMinor: 75600, livemode: true, createdAt: "2026-08-24T14:22:00.000Z" }] });
    stubFetch({ testMode: true });
    render(<RefundView orderId={ORDER_ID} billId={BILL_ID} />);

    expect((await screen.findByTestId("refund-live-warning")).textContent).toBe("Live payment - this refunds real money");
    await userEvent.click(screen.getByTestId("refund-line-select-line-naan"));
    await userEvent.click(screen.getByTestId("process-refund"));
    expect((await screen.findByTestId("manager-pin-warning")).textContent).toBe("Live payment - this refunds real money");
    await userEvent.click(screen.getByTestId("manager-pin-dialog-cancel"));

    await userEvent.click(screen.getByTestId("refund-method-cash"));
    expect(screen.queryByTestId("refund-live-warning")).toBeNull();
  });
});

describe("RefundView - ineligible bill", () => {
  it("refuses to show refund controls for a bill that isn't finalized yet", async () => {
    bill = makeFinalizedBill({ status: "open", finalizedAt: null });
    stubFetch();
    render(<RefundView orderId={ORDER_ID} billId={BILL_ID} />);

    await screen.findByTestId("refund-not-eligible");
    expect(screen.queryByTestId("refund-config-panel")).toBeNull();
  });
});

describe("RefundView - custom amount (restiq-web#474)", () => {
  async function key(entry: string) {
    for (const k of entry) {
      await userEvent.click(screen.getByTestId(k === "." ? "refund-amount-keypad-decimal" : `refund-amount-keypad-digit-${k}`));
    }
  }

  async function approve() {
    await userEvent.click(screen.getByTestId("process-refund"));
    const dialog = await screen.findByTestId("manager-pin-dialog");
    for (const digit of "1234") {
      await userEvent.click(within(dialog).getByTestId(`manager-pin-dialog-digit-${digit}`));
    }
    await userEvent.selectOptions(within(dialog).getByTestId("manager-pin-dialog-reason-select"), "customer-complaint");
    await userEvent.click(within(dialog).getByTestId("manager-pin-dialog-confirm"));
  }

  it("posts the keyed amount with no lines and shows it on the credit note", async () => {
    bill = makeFinalizedBill();
    stubFetch();
    render(<RefundView orderId={ORDER_ID} billId={BILL_ID} />);

    await screen.findByTestId("refund-config-panel");
    await userEvent.click(screen.getByTestId("refund-mode-amount"));
    expect(screen.getByTestId("refund-mode-amount").getAttribute("aria-pressed")).toBe("true");
    expect(screen.queryByTestId("refund-line-list")).toBeNull();
    expect(screen.getByTestId("process-refund")).toHaveProperty("disabled", true);

    await key("50.5");
    await approve();

    await screen.findByTestId("credit-note-result");
    expect(refundRequests).toHaveLength(1);
    expect(refundRequests[0]).toEqual({ amountMinor: 5050, reason: "Customer complaint", managerPin: "1234", method: "cash" });
    expect(screen.getByTestId("credit-note-custom-amount").textContent).toContain("₹50.50");
    expect(screen.queryByTestId("credit-note-lines")).toBeNull();
    expect(screen.getByTestId("credit-note-number").textContent).toContain("#482");
  });

  it("caps the amount at what earlier credit notes left", async () => {
    bill = makeFinalizedBill();
    stubFetch({ creditNotes: [{ amountMinor: 70000 }] });
    render(<RefundView orderId={ORDER_ID} billId={BILL_ID} />);

    await screen.findByTestId("refund-config-panel");
    await userEvent.click(screen.getByTestId("refund-mode-amount"));
    await waitFor(() => expect(screen.getByTestId("refund-amount-left").textContent).toContain("₹56.00"));

    await key("57");
    expect(screen.getByTestId("refund-amount-over").textContent).toContain("₹56.00");
    expect(screen.getByTestId("process-refund")).toHaveProperty("disabled", true);

    await userEvent.click(screen.getByTestId("refund-amount-keypad-backspace"));
    await key("6");
    expect(screen.queryByTestId("refund-amount-over")).toBeNull();
    expect(screen.getByTestId("process-refund")).toHaveProperty("disabled", false);
  });

  it("By item says what was already refunded and blocks a selection over what is left (restiq-web#560)", async () => {
    bill = makeFinalizedBill();
    stubFetch({ creditNotes: [{ amountMinor: 60000 }] });
    render(<RefundView orderId={ORDER_ID} billId={BILL_ID} />);

    await screen.findByTestId("refund-config-panel");
    expect((await screen.findByTestId("refund-items-already-refunded")).textContent).toBe(
      "Part of this bill was already refunded (₹600.00). Left to refund: ₹156.00.",
    );

    await userEvent.click(screen.getByTestId("refund-line-select-line-paneer"));
    expect(screen.getByTestId("refund-items-over").textContent).toBe("This is more than is left to refund.");
    expect(screen.getByTestId("process-refund")).toHaveProperty("disabled", true);

    await userEvent.click(screen.getByTestId("refund-line-select-line-paneer"));
    await userEvent.click(screen.getByTestId("refund-line-select-line-naan"));
    expect(screen.queryByTestId("refund-items-over")).toBeNull();
    expect(screen.getByTestId("process-refund")).toHaveProperty("disabled", false);
  });

  it("By item shows no refunded notice on a bill with no earlier refund", async () => {
    bill = makeFinalizedBill();
    stubFetch();
    render(<RefundView orderId={ORDER_ID} billId={BILL_ID} />);

    await screen.findByTestId("refund-config-panel");
    await userEvent.click(screen.getByTestId("refund-line-select-line-paneer"));
    await waitFor(() => expect(screen.getByTestId("process-refund")).toHaveProperty("disabled", false));
    expect(screen.queryByTestId("refund-items-already-refunded")).toBeNull();
  });

  it("shows the server's over_refund message", async () => {
    bill = makeFinalizedBill();
    stubFetch({ overRefund: true });
    render(<RefundView orderId={ORDER_ID} billId={BILL_ID} />);

    await screen.findByTestId("refund-config-panel");
    await userEvent.click(screen.getByTestId("refund-mode-amount"));
    await waitFor(() => expect(screen.getByTestId("refund-amount-left").textContent).toContain("₹756.00"));
    await key("100");
    await approve();

    expect((await screen.findByTestId("manager-pin-dialog-error")).textContent).toBe("Only ₹56.00 is left to refund on this bill.");
    expect(screen.queryByTestId("credit-note-result")).toBeNull();
  });
});
