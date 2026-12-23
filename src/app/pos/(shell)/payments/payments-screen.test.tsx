// Payments today (issue #253): renders the backend's per-method totals and
// rows newest-first as served, shows the empty state honestly, and retries.
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { PaymentHistoryView } from "../../api";
import { methodLabel, PaymentsScreen } from "./payments-screen";

const OUTLET_ID = "outlet-1";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

const VIEW: PaymentHistoryView = {
  outletId: OUTLET_ID,
  date: "2026-09-16",
  asOf: "2026-09-16T09:32:00.000Z",
  currency: "INR",
  totalMinor: 42000,
  count: 3,
  byMethod: [
    { method: "cash", count: 1, amountMinor: 21000 },
    { method: "upi_manual", count: 1, amountMinor: 11000 },
    { method: "external", count: 1, amountMinor: 10000 },
  ],
  payments: [
    { id: "t3", billId: "b2", billNumber: 2, orderId: "o2", tableLabel: null, tokenNumber: 14, method: "external", amountMinor: 10000, reference: "EFT-1", takenBy: { staffId: "s2", name: "Ravi" }, createdAt: "2026-09-16T09:30:00.000Z" },
    { id: "t2", billId: "b2", billNumber: 2, orderId: "o2", tableLabel: null, tokenNumber: 14, method: "upi_manual", amountMinor: 11000, reference: null, takenBy: { staffId: "s2", name: "Ravi" }, createdAt: "2026-09-16T09:30:00.000Z" },
    { id: "t1", billId: "b1", billNumber: 1, orderId: "o1", tableLabel: "T1", tokenNumber: null, method: "cash", amountMinor: 21000, reference: null, takenBy: { staffId: "s1", name: "Asha" }, createdAt: "2026-09-16T08:10:00.000Z" },
  ],
};

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("PaymentsScreen", () => {
  it("renders totals per method and the rows as served", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn((input: RequestInfo | URL) => {
        expect(String(input)).toBe(`/pos/api/outlets/${OUTLET_ID}/payments`);
        return Promise.resolve(jsonResponse(VIEW));
      }),
    );
    render(<PaymentsScreen outletId={OUTLET_ID} />);

    expect(await screen.findByTestId("pos-payments-content")).toBeTruthy();
    expect(screen.getByTestId("pos-payments-summary").textContent).toBe("3 payments · ₹420.00 · 16 Sept 2026");
    expect(screen.getByTestId("pos-payments-total-cash").textContent).toContain("₹210.00");
    expect(screen.getByTestId("pos-payments-total-external").textContent).toContain("Other");

    const rows = screen.getAllByTestId(/^pos-payment-row-/).map((row) => row.getAttribute("data-testid"));
    expect(rows).toEqual(["pos-payment-row-t3", "pos-payment-row-t2", "pos-payment-row-t1"]);
    expect(screen.getByTestId("pos-payment-row-t1").textContent).toContain("#1 · T1");
    expect(screen.getByTestId("pos-payment-row-t1").textContent).toContain("Asha");
    expect(screen.getByTestId("pos-payment-row-t3").textContent).toContain("#2 · Token 14");
    expect(screen.getByTestId("pos-payment-row-t3").textContent).toContain("EFT-1");
  });

  it("offers Refund once per finalised bill, linking to that bill's refund screen (issue #405)", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse(VIEW)));
    render(<PaymentsScreen outletId={OUTLET_ID} />);
    await screen.findByTestId("pos-payments-content");

    const links = screen.getAllByTestId(/^pos-payment-refund-/);
    expect(links.map((link) => link.getAttribute("data-testid"))).toEqual(["pos-payment-refund-b2", "pos-payment-refund-b1"]);
    expect(screen.getByTestId("pos-payment-refund-b2").getAttribute("href")).toBe("/pos/orders/refund?orderId=o2&billId=b2&from=payments");
    expect(screen.getByTestId("pos-payment-row-t3").contains(screen.getByTestId("pos-payment-refund-b2"))).toBe(true);
  });

  // restiq-web#386: card payments that landed after the bill was already paid.
  const REFUNDS_DUE = [
    { id: "pi1", billId: "b9", billNumber: 9, orderId: "o9", tableLabel: "T4", tokenNumber: null, method: "card_online", amountMinor: 35000, flaggedAt: "2026-09-15T10:05:00.000Z" },
    { id: "pi2", billId: "b8", billNumber: null, orderId: "o8", tableLabel: null, tokenNumber: 21, method: "card_terminal", amountMinor: 12050, flaggedAt: "2026-09-14T18:40:00.000Z" },
  ];

  it("lists refunds owed above the totals and table (restiq-web#386)", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse({ ...VIEW, refundsDue: REFUNDS_DUE })));
    render(<PaymentsScreen outletId={OUTLET_ID} />);
    const panel = await screen.findByTestId("pos-payments-refunds-due");

    expect(panel.getAttribute("role")).toBe("status");
    expect(screen.getByTestId("pos-payments-refunds-due-count").textContent).toContain("2");
    expect(panel.textContent).toContain("Refund each one here - a manager approves it.");
    const first = screen.getByTestId("pos-payments-refund-due-pi1").textContent ?? "";
    expect(first).toContain("Bill #9");
    expect(first).toContain("Table T4");
    expect(first).toContain(methodLabel("card_online"));
    expect(first).toContain("₹350.00");
    expect(first).toContain("15 Sept");
    const second = screen.getByTestId("pos-payments-refund-due-pi2").textContent ?? "";
    expect(second).not.toContain("Bill #");
    expect(second).toContain("Token 21");
    expect(second).toContain("₹120.50");

    // Above the totals and the table, which are unchanged.
    const totals = screen.getByTestId("pos-payments-totals");
    expect(panel.compareDocumentPosition(totals) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByTestId("pos-payments-total-cash").textContent).toContain("₹210.00");
    expect(screen.getAllByTestId(/^pos-payment-row-/)).toHaveLength(3);
  });

  // restiq-web#468: refund a row owed from the till - manager PIN + reason, then the list reloads.
  async function approveRefundDue(id: string) {
    await userEvent.click(await screen.findByTestId(`pos-payments-refund-due-action-${id}`));
    const dialog = await screen.findByTestId("manager-pin-dialog");
    for (const digit of "1234") await userEvent.click(within(dialog).getByTestId(`manager-pin-dialog-digit-${digit}`));
    await userEvent.selectOptions(within(dialog).getByTestId("manager-pin-dialog-reason-select"), "duplicate-charge");
    await userEvent.click(within(dialog).getByTestId("manager-pin-dialog-confirm"));
  }

  it("refunds a payment owed after manager approval and reloads the list without it (restiq-web#468)", async () => {
    let refunded = false;
    const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>((input) => {
      if (String(input).endsWith("/refund-due")) {
        refunded = true;
        return Promise.resolve(jsonResponse({ id: "pi1", billId: "b9", amountMinor: 35000, refunded: true }));
      }
      return Promise.resolve(jsonResponse({ ...VIEW, refundsDue: refunded ? REFUNDS_DUE.slice(1) : REFUNDS_DUE }));
    });
    vi.stubGlobal("fetch", fetchMock);
    render(<PaymentsScreen outletId={OUTLET_ID} />);
    await userEvent.click(await screen.findByTestId("pos-payments-refund-due-action-pi1"));
    // restiq-web#500: the manager sees the amount and where it goes back to.
    expect((await screen.findByTestId("manager-pin-summary")).textContent).toBe("Refund ₹350.00 to Card (online)");
    await userEvent.click(screen.getByTestId("manager-pin-dialog-cancel"));
    await approveRefundDue("pi1");

    await waitFor(() => expect(screen.queryByTestId("pos-payments-refund-due-pi1")).toBeNull());
    expect(screen.getByTestId("pos-payments-refund-due-pi2")).toBeTruthy();
    expect(screen.queryByTestId("manager-pin-dialog")).toBeNull();
    const post = fetchMock.mock.calls.find(([url]) => String(url).endsWith("/refund-due"));
    expect(String(post?.[0])).toBe("/pos/api/payment-intents/pi1/refund-due");
    expect(post?.[1]?.method).toBe("POST");
    expect(JSON.parse(String(post?.[1]?.body))).toEqual({ managerPin: "1234", reason: "Duplicate charge" });
  });

  it("keeps the row and shows the server's message when the refund fails (restiq-web#468)", async () => {
    const message = "Your card is not refundable right now";
    const fetchMock = vi.fn((input: RequestInfo | URL) =>
      Promise.resolve(
        String(input).endsWith("/refund-due")
          ? jsonResponse({ error: { code: "refund_failed", message } }, 502)
          : jsonResponse({ ...VIEW, refundsDue: REFUNDS_DUE }),
      ),
    );
    vi.stubGlobal("fetch", fetchMock);
    render(<PaymentsScreen outletId={OUTLET_ID} />);
    await approveRefundDue("pi1");

    expect((await screen.findByTestId("manager-pin-dialog-error")).textContent).toContain(message);
    expect(screen.getByTestId("pos-payments-refund-due-pi1")).toBeTruthy();
    // No reload after a refusal.
    expect(fetchMock.mock.calls.filter(([url]) => String(url).endsWith("/payments"))).toHaveLength(1);
  });

  it("shows no refunds panel when refundsDue is empty or missing (restiq-web#386)", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(jsonResponse({ ...VIEW, refundsDue: [] })).mockResolvedValueOnce(jsonResponse(VIEW)));
    const { unmount } = render(<PaymentsScreen outletId={OUTLET_ID} />);
    await screen.findByTestId("pos-payments-content");
    expect(screen.queryByTestId("pos-payments-refunds-due")).toBeNull();
    unmount();
    render(<PaymentsScreen outletId={OUTLET_ID} />);
    await screen.findByTestId("pos-payments-content");
    expect(screen.queryByTestId("pos-payments-refunds-due")).toBeNull();
  });

  it("shows the empty state when nothing has been taken today", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse({ ...VIEW, totalMinor: 0, count: 0, byMethod: [], payments: [] })));
    render(<PaymentsScreen outletId={OUTLET_ID} />);
    expect(await screen.findByTestId("pos-payments-empty")).toBeTruthy();
    expect(screen.queryByTestId("pos-payments-totals")).toBeNull();
  });

  it("offers retry on failure and reloads", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(jsonResponse({ error: { code: "boom", message: "nope" } }, 500)).mockResolvedValueOnce(jsonResponse(VIEW));
    vi.stubGlobal("fetch", fetchMock);
    render(<PaymentsScreen outletId={OUTLET_ID} />);
    expect(await screen.findByTestId("pos-payments-load-error")).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: /retry|try again/i }));
    expect(await screen.findByTestId("pos-payments-content")).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  // restiq-web#594: a refund goes back in the world the payment was taken in, whatever mode the restaurant is in now.
  describe("live payments (restiq-web#594)", () => {
    const LIVE_VIEW: PaymentHistoryView = {
      ...VIEW,
      payments: [
        { ...VIEW.payments[0], id: "live", billId: "b5", method: "card_online", livemode: true },
        { ...VIEW.payments[1], id: "sandbox", billId: "b6", method: "card_online", livemode: false },
        { ...VIEW.payments[2], livemode: null },
      ],
      refundsDue: [
        { ...REFUNDS_DUE[0], livemode: true },
        { ...REFUNDS_DUE[1], livemode: false },
      ],
    };
    function stubTenant(tenant: () => Response) {
      const fetchMock = vi.fn((input: RequestInfo | URL) => Promise.resolve(String(input) === "/pos/api/tenant" ? tenant() : jsonResponse(LIVE_VIEW)));
      vi.stubGlobal("fetch", fetchMock);
      return fetchMock;
    }

    it.each([
      ["in Test mode", () => jsonResponse({ testMode: true })],
      ["when the mode can't be read", () => jsonResponse({ error: { code: "nope", message: "nope" } }, 404)],
    ])("tags them and warns in the refund confirmation %s", async (_label, tenant) => {
      stubTenant(tenant);
      render(<PaymentsScreen outletId={OUTLET_ID} />);
      expect((await screen.findByTestId("pos-payment-live-live")).textContent).toBe("Live payment - real refund");
      expect(screen.getAllByTestId(/^pos-payment-live-/)).toHaveLength(1);
      expect(screen.getAllByTestId(/^pos-payments-refund-due-live-/).map((tag) => tag.dataset.testid)).toEqual(["pos-payments-refund-due-live-pi1"]);

      await userEvent.click(screen.getByTestId("pos-payments-refund-due-action-pi1"));
      expect((await screen.findByTestId("manager-pin-warning")).textContent).toBe("Live payment - this refunds real money");
      await userEvent.click(screen.getByTestId("manager-pin-dialog-cancel"));
      await userEvent.click(screen.getByTestId("pos-payments-refund-due-action-pi2"));
      await screen.findByTestId("manager-pin-dialog");
      expect(screen.queryByTestId("manager-pin-warning")).toBeNull();
    });

    it("says nothing extra at a Live restaurant", async () => {
      const fetchMock = stubTenant(() => jsonResponse({ testMode: false }));
      render(<PaymentsScreen outletId={OUTLET_ID} />);
      await screen.findByTestId("pos-payments-content");
      await waitFor(() => expect(fetchMock.mock.calls.some(([input]) => String(input) === "/pos/api/tenant")).toBe(true));
      await userEvent.click(screen.getByTestId("pos-payments-refund-due-action-pi1"));
      await screen.findByTestId("manager-pin-dialog");
      expect(screen.queryByTestId("manager-pin-warning")).toBeNull();
      expect(screen.queryByTestId("pos-payment-live-live")).toBeNull();
    });
  });
});
