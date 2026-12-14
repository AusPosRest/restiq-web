import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CheckoutScreen } from "./checkout-screen";
import type { GuestBillView } from "./checkout-api";

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

function routedFetch(handlers: Record<string, () => Response>): ReturnType<typeof vi.fn> {
  return vi.fn((url: string, init?: RequestInit) => {
    const method = (init?.method ?? "GET").toUpperCase();
    const key = `${method} ${url}`;
    const handler = handlers[key];
    if (!handler) throw new Error(`Unhandled fetch: ${key}`);
    return Promise.resolve(handler());
  });
}

// Issue #403: the bill's currency comes from the menu - the cart the order emptied falls back to INR.
function menuIn(currency: string) {
  return { outletId: "out1", categories: [{ id: "c1", name: "Mains", sortOrder: 0, items: [{ id: "i1", priceMinor: 500, currency, variants: [] }] }] };
}

const TWO_GUEST_BILL: GuestBillView = {
  id: "b1",
  orderId: "o1",
  billNumber: null,
  subtotalMinor: 50000,
  taxMinor: 2500,
  discountMinor: null,
  discountReason: null,
  totalMinor: 52500,
  status: "open",
  createdAt: "2026-08-29T10:00:00.000Z",
  finalizedAt: null,
  tenders: [],
  shares: [
    { guestId: "g1", guestName: "Ananya", amountMinor: 26250, status: "outstanding", payerPhone: null, paidAt: null },
    { guestId: "g2", guestName: "Rohan", amountMinor: 26250, status: "outstanding", payerPhone: null, paidAt: null },
  ],
};

describe("CheckoutScreen", () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
  });
  afterEach(cleanup);

  it("shows a no-order state when no orderId is given, with nothing fetched", () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => {
        throw new Error("should not fetch without an orderId");
      }),
    );
    render(<CheckoutScreen orderId={null} myGuestId="g1" />);
    expect(screen.getByTestId("checkout-no-order")).toBeTruthy();
  });

  it("CU-24/PE-10: splits the tax like the till, prices in the tenant's currency, and offers a receipt once paid", async () => {
    const split = {
      ...TWO_GUEST_BILL,
      taxBreakdown: [
        { label: "CGST", ratePercent: 2.5, amountMinor: 1250 },
        { label: "SGST", ratePercent: 2.5, amountMinor: 1250 },
      ],
    };
    const fetchMock = routedFetch({
      "POST /qr/api/orders/o1/bill": () => jsonResponse(200, split),
      "GET /qr/api/menu": () => jsonResponse(200, menuIn("INR")),
    });
    vi.stubGlobal("fetch", fetchMock);
    render(<CheckoutScreen orderId="o1" myGuestId="g1" />);
    const summary = await screen.findByTestId("checkout-bill-summary");
    expect(summary.textContent).toContain("CGST (2.5%)₹12.50");
    expect(summary.textContent).toContain("SGST (2.5%)₹12.50");
    expect(summary.textContent).not.toContain("Tax₹");
    cleanup();

    const paid = { ...split, status: "finalized" as const, billNumber: 12, subtotalMinor: 1500, totalMinor: 1500, taxBreakdown: [{ label: "GST", ratePercent: 10, amountMinor: 136 }], pricesIncludeTax: true };
    const invoice = {
      invoiceNumber: "12",
      title: "Tax Invoice",
      issuedAt: "2026-10-11T08:00:00.000Z",
      currency: "AUD",
      seller: { legalEntityName: "Harbour Pty Ltd", registrationLabel: "ABN", registrationNumber: "51824753556", outletName: "Bondi", outletAddress: "1 Beach Rd" },
      lines: [{ name: "Flat White", quantity: 3, unitPriceMinor: 500, lineTotalMinor: 1500 }],
      subtotalMinor: 1500,
      discountMinor: null,
      taxBreakdown: [{ label: "GST", ratePercent: 10, amountMinor: 136 }],
      taxMinor: 136,
      totalMinor: 1500,
      tenders: [{ method: "upi_qr", amountMinor: 1500, createdAt: "2026-10-11T08:00:00.000Z" }],
      footerMessage: null,
    };
    vi.stubGlobal(
      "fetch",
      routedFetch({
        "POST /qr/api/orders/o1/bill": () => jsonResponse(200, paid),
        "GET /qr/api/menu": () => jsonResponse(200, menuIn("AUD")),
        "GET /qr/api/bills/b1/invoice": () => jsonResponse(200, invoice),
      }),
    );
    render(<CheckoutScreen orderId="o1" myGuestId="g1" />);
    await screen.findByTestId("checkout-settled");
    await waitFor(() => expect(screen.getByTestId("checkout-settled").textContent).toContain("A$15.00"));
    await userEvent.click(screen.getByTestId("checkout-show-receipt"));
    expect((await screen.findByTestId("kiosk-receipt")).textContent).toContain("Flat White");
    expect(screen.getByTestId("kiosk-receipt-total").textContent).toContain("A$15.00");
  });

  it("renders the same bill on a 200 (any guest re-requesting an order that already has one - restiq-backend#98 made the POST idempotent per order, resolving the create race with no client-side fallback)", async () => {
    const fetchMock = routedFetch({
      "POST /qr/api/orders/o1/bill": () => jsonResponse(200, TWO_GUEST_BILL),
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<CheckoutScreen orderId="o1" myGuestId="g1" />);

    expect(await screen.findByTestId("checkout-bill-summary")).toBeTruthy();
    expect(screen.getByTestId("checkout-total").textContent).toBe("₹525.00");
    expect(fetchMock.mock.calls.filter(([url]) => String(url).includes("/bill"))).toHaveLength(1);
  });

  it("renders every guest's share, with the caller's own row emphasized and the only one offering a pay action", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse(201, TWO_GUEST_BILL)));
    render(<CheckoutScreen orderId="o1" myGuestId="g1" />);

    await screen.findByTestId("checkout-share-g1");
    expect(screen.getByTestId("checkout-share-g1").querySelector('[data-testid="guest-chip-mine"]')).toBeTruthy();
    expect(screen.getByTestId("checkout-share-g2").querySelector('[data-testid="guest-chip-mine"]')).toBeNull();

    // Only the caller's own outstanding row exposes a Pay action.
    expect(screen.getAllByTestId("checkout-pay-own")).toHaveLength(1);
    expect(screen.getByTestId("checkout-share-outstanding-g2")).toBeTruthy();
    expect(screen.getByTestId("checkout-share-g2").querySelector("button")).toBeNull();
  });

  it("a successful simulated payment for the caller's own share marks it paid", async () => {
    const paidBill: GuestBillView = {
      ...TWO_GUEST_BILL,
      shares: [
        { ...TWO_GUEST_BILL.shares[0], status: "paid", paidAt: "2026-08-29T10:05:00.000Z" },
        TWO_GUEST_BILL.shares[1],
      ],
    };
    const fetchMock = routedFetch({
      "POST /qr/api/orders/o1/bill": () => jsonResponse(201, TWO_GUEST_BILL),
      "POST /qr/api/bills/b1/shares/g1/pay": () => jsonResponse(200, paidBill),
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<CheckoutScreen orderId="o1" myGuestId="g1" />);
    await userEvent.click(await screen.findByTestId("checkout-pay-own"));
    expect(await screen.findByTestId("checkout-demo-badge")).toBeTruthy();

    await userEvent.click(screen.getByTestId("checkout-simulate-success"));

    expect(await screen.findByTestId("checkout-share-paid-g1")).toBeTruthy();
    expect(screen.queryByTestId("checkout-payment-sheet")).toBeNull();

    const [, init] = fetchMock.mock.calls.find(([url]) => url === "/qr/api/bills/b1/shares/g1/pay") as [string, RequestInit];
    expect(JSON.parse(init.body as string)).toEqual({ simulatedOutcome: "success" });
  });

  it("a simulated failure leaves the share outstanding and shows a calm retry note, never an alert", async () => {
    const fetchMock = routedFetch({
      "POST /qr/api/orders/o1/bill": () => jsonResponse(201, TWO_GUEST_BILL),
      "POST /qr/api/bills/b1/shares/g1/pay": () => jsonResponse(200, TWO_GUEST_BILL), // unchanged: still outstanding
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<CheckoutScreen orderId="o1" myGuestId="g1" />);
    await userEvent.click(await screen.findByTestId("checkout-pay-own"));
    await userEvent.click(screen.getByTestId("checkout-simulate-failure"));

    expect(await screen.findByTestId("checkout-share-failed-g1")).toBeTruthy();
    expect(screen.queryByTestId("checkout-share-paid-g1")).toBeNull();
    expect(screen.getByTestId("checkout-pay-own")).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("pay-all settles the whole bill in one simulated payment", async () => {
    const finalizedBill: GuestBillView = {
      ...TWO_GUEST_BILL,
      status: "finalized",
      billNumber: 7,
      finalizedAt: "2026-08-29T10:10:00.000Z",
      tenders: [{ id: "t1", method: "upi_manual", amountMinor: 52500, createdAt: "2026-08-29T10:10:00.000Z" }],
      shares: TWO_GUEST_BILL.shares.map((share) => ({ ...share, status: "paid", paidAt: "2026-08-29T10:10:00.000Z" })),
    };
    const fetchMock = routedFetch({
      "POST /qr/api/orders/o1/bill": () => jsonResponse(201, TWO_GUEST_BILL),
      "POST /qr/api/bills/b1/pay-all": () => jsonResponse(200, finalizedBill),
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<CheckoutScreen orderId="o1" myGuestId="g1" />);
    await userEvent.click(await screen.findByTestId("checkout-mode-all"));
    await userEvent.click(await screen.findByTestId("checkout-pay-all"));
    await userEvent.click(screen.getByTestId("checkout-simulate-success"));

    expect(await screen.findByTestId("checkout-settled")).toBeTruthy();
    expect(screen.getByTestId("checkout-settled").textContent).toContain("₹525.00");
  });

  it("blocks pay-all with an explanation once any share is already paid individually", async () => {
    const partiallyPaidBill: GuestBillView = {
      ...TWO_GUEST_BILL,
      shares: [{ ...TWO_GUEST_BILL.shares[0], status: "paid", paidAt: "2026-08-29T10:05:00.000Z" }, TWO_GUEST_BILL.shares[1]],
    };
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse(201, partiallyPaidBill)));

    render(<CheckoutScreen orderId="o1" myGuestId="g1" />);
    await userEvent.click(await screen.findByTestId("checkout-mode-all"));

    expect(await screen.findByTestId("checkout-payall-blocked")).toBeTruthy();
    expect(screen.queryByTestId("checkout-pay-all")).toBeNull();
  });

  it("routes a 410 to the settled/session-complete framing, not a dead screen or generic error", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse(410, { error: { code: "session_closed", message: "This table session has ended" } })));

    render(<CheckoutScreen orderId="o1" myGuestId="g1" />);

    const ended = await screen.findByTestId("qr-session-ended");
    expect(ended.textContent).toContain("Thanks for dining with us!");
  });

  it("formats the bill summary's money fields from minor units", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse(201, TWO_GUEST_BILL)));
    render(<CheckoutScreen orderId="o1" myGuestId="g1" />);

    await screen.findByTestId("checkout-bill-summary");
    const summary = screen.getByTestId("checkout-bill-summary");
    expect(summary.textContent).toContain("₹500.00"); // subtotal
    expect(summary.textContent).toContain("₹25.00"); // tax
    expect(screen.getByTestId("checkout-total").textContent).toBe("₹525.00");
    expect(screen.getByTestId("checkout-back-to-menu").getAttribute("href")).toBe("/qr/menu"); // #509
  });

  it("shows an error state with retry when the initial load fails outright", async () => {
    const fetchMock = vi.fn().mockRejectedValueOnce(new Error("network down")).mockResolvedValueOnce(jsonResponse(201, TWO_GUEST_BILL));
    vi.stubGlobal("fetch", fetchMock);

    render(<CheckoutScreen orderId="o1" myGuestId="g1" />);
    const retry = await screen.findByTestId("checkout-retry");
    expect(screen.getByTestId("checkout-back-to-menu").getAttribute("href")).toBe("/qr/menu"); // #509
    await userEvent.click(retry);

    await waitFor(() => expect(screen.getByTestId("checkout-bill-summary")).toBeTruthy());
  });

  it("issue #403: an AUD tenant's bill is in A$, even though the emptied cart says INR", async () => {
    vi.stubGlobal(
      "fetch",
      routedFetch({
        "POST /qr/api/orders/o1/bill": () => jsonResponse(201, { ...TWO_GUEST_BILL, totalMinor: 3100 }),
        "GET /qr/api/cart": () => jsonResponse(200, { currency: "INR", guests: [], totalMinor: 0 }),
        "GET /qr/api/menu": () => jsonResponse(200, menuIn("AUD")),
      }),
    );
    render(<CheckoutScreen orderId="o1" myGuestId="g1" />);

    expect((await screen.findByTestId("checkout-total")).textContent).toBe("A$31.00");
    expect(screen.getByTestId("checkout-bill-summary").textContent).not.toContain("₹");
  });

  it("issue #494: while a card payment is being confirmed, both pay buttons are locked and open no sheet", async () => {
    // Back from a Stripe redirect that reported success, but the sync call fails - the pending notice.
    window.history.replaceState(null, "", "/qr/checkout?card_intent=pi_1&redirect_status=succeeded");
    vi.stubGlobal(
      "fetch",
      routedFetch({
        "POST /qr/api/orders/o1/bill": () => jsonResponse(201, TWO_GUEST_BILL),
        "POST /qr/api/card-payments/pi_1/sync": () => jsonResponse(500, { error: { code: "internal", message: "boom" } }),
      }),
    );
    render(<CheckoutScreen orderId="o1" myGuestId="g1" />);
    expect(await screen.findByTestId("checkout-card-pending")).toBeTruthy();

    const own = screen.getByTestId("checkout-pay-own") as HTMLButtonElement;
    expect(own.disabled).toBe(true);
    expect(own.textContent).toBe("Checking your payment...");
    await userEvent.click(own);
    expect(screen.queryByTestId("checkout-payment-sheet")).toBeNull();

    await userEvent.click(screen.getByTestId("checkout-mode-all"));
    const all = screen.getByTestId("checkout-pay-all") as HTMLButtonElement;
    expect(all.disabled).toBe(true);
    expect(all.textContent).toBe("Checking your payment...");
    await userEvent.click(all);
    expect(screen.queryByTestId("checkout-payment-sheet")).toBeNull();
  });

  it("issue #494: with no card notice, both pay buttons are enabled as before", async () => {
    vi.stubGlobal("fetch", routedFetch({ "POST /qr/api/orders/o1/bill": () => jsonResponse(201, TWO_GUEST_BILL) }));
    render(<CheckoutScreen orderId="o1" myGuestId="g1" />);

    const own = (await screen.findByTestId("checkout-pay-own")) as HTMLButtonElement;
    expect(own.disabled).toBe(false);
    expect(own.textContent).toBe("Pay your share");
    await userEvent.click(screen.getByTestId("checkout-mode-all"));
    const all = screen.getByTestId("checkout-pay-all") as HTMLButtonElement;
    expect(all.disabled).toBe(false);
    expect(all.textContent).toContain("Pay full bill");
  });

  it("issue #404: no pay sheet when the bill says payments aren't available - pay at the counter instead", async () => {
    vi.stubGlobal("fetch", routedFetch({ "POST /qr/api/orders/o1/bill": () => jsonResponse(201, { ...TWO_GUEST_BILL, paymentsAvailable: false }) }));
    render(<CheckoutScreen orderId="o1" myGuestId="g1" />);

    expect((await screen.findByTestId("checkout-pay-at-counter")).textContent).toContain("Please pay at the counter");
    expect(screen.queryByTestId("checkout-pay-own")).toBeNull();
    expect(screen.queryByTestId("checkout-mode-all")).toBeNull();
    expect(screen.queryByTestId("checkout-payment-sheet")).toBeNull();
  });

  it("issue #404: a provider_unavailable 409 closes the sheet and shows pay at the counter", async () => {
    vi.stubGlobal(
      "fetch",
      routedFetch({
        "POST /qr/api/orders/o1/bill": () => jsonResponse(201, TWO_GUEST_BILL),
        "POST /qr/api/bills/b1/shares/g1/pay": () =>
          jsonResponse(409, { error: { code: "provider_unavailable", message: "Paying from your phone is not available here yet - please pay at the counter" } }),
      }),
    );
    render(<CheckoutScreen orderId="o1" myGuestId="g1" />);
    await userEvent.click(await screen.findByTestId("checkout-pay-own"));
    await userEvent.click(screen.getByTestId("checkout-simulate-success"));

    expect((await screen.findByTestId("checkout-pay-at-counter")).textContent).toContain("Please pay at the counter");
    expect(screen.queryByTestId("checkout-payment-sheet")).toBeNull();
    expect(screen.queryByTestId("checkout-pay-own")).toBeNull();
  });
  describe("issue #510: keeps the bill up to date while others pay", () => {
    beforeEach(() => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
    });
    afterEach(() => {
      vi.useRealTimers();
    });

    const billReads = (fetchMock: ReturnType<typeof vi.fn>) => fetchMock.mock.calls.filter(([url]) => url === "/qr/api/orders/o1/bill").length;

    it("re-reads the bill every 5 s and shows another guest's share as paid", async () => {
      const rohanPaid: GuestBillView = { ...TWO_GUEST_BILL, shares: [TWO_GUEST_BILL.shares[0], { ...TWO_GUEST_BILL.shares[1], status: "paid", paidAt: "2026-08-29T10:05:00.000Z" }] };
      const bills = [TWO_GUEST_BILL, rohanPaid];
      const fetchMock = routedFetch({ "POST /qr/api/orders/o1/bill": () => jsonResponse(200, bills.shift() ?? rohanPaid) });
      vi.stubGlobal("fetch", fetchMock);
      render(<CheckoutScreen orderId="o1" myGuestId="g1" />);
      expect(await screen.findByTestId("checkout-share-outstanding-g2")).toBeTruthy();
      expect(billReads(fetchMock)).toBe(1);

      await act(() => vi.advanceTimersByTimeAsync(5_000));
      expect(billReads(fetchMock)).toBe(2);
      expect(await screen.findByTestId("checkout-share-paid-g2")).toBeTruthy();
    });

    it("stops reading once the bill is settled", async () => {
      const settled: GuestBillView = { ...TWO_GUEST_BILL, status: "finalized", billNumber: 7 };
      const fetchMock = routedFetch({
        "POST /qr/api/orders/o1/bill": () => jsonResponse(200, settled),
        "GET /qr/api/menu": () => jsonResponse(200, menuIn("INR")),
      });
      vi.stubGlobal("fetch", fetchMock);
      render(<CheckoutScreen orderId="o1" myGuestId="g1" />);
      expect(await screen.findByTestId("checkout-settled")).toBeTruthy();

      await act(() => vi.advanceTimersByTimeAsync(15_000));
      expect(billReads(fetchMock)).toBe(1);
    });

    it("a failed poll leaves the bill on screen", async () => {
      const responses = [jsonResponse(200, TWO_GUEST_BILL), jsonResponse(500, { error: { code: "internal", message: "boom" } })];
      const fetchMock = routedFetch({ "POST /qr/api/orders/o1/bill": () => responses.shift() ?? jsonResponse(500, { error: { code: "internal", message: "boom" } }) });
      vi.stubGlobal("fetch", fetchMock);
      render(<CheckoutScreen orderId="o1" myGuestId="g1" />);
      expect(await screen.findByTestId("checkout-bill-summary")).toBeTruthy();

      await act(() => vi.advanceTimersByTimeAsync(5_000));
      expect(billReads(fetchMock)).toBe(2);
      expect(screen.getByTestId("checkout-total").textContent).toBe("₹525.00");
      expect(screen.getByTestId("checkout-share-outstanding-g2")).toBeTruthy();
      expect(screen.queryByTestId("checkout-error")).toBeNull();
    });
  });
});
