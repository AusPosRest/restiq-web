// restiq-web#369 (AP-pe-6 / AP-se-20): with a discount pending, the CGST/SGST
// lines are on the discounted value, so discount + tax lines add up to TOTAL.
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { BillSummary } from "./bill-summary";
import type { BillView } from "./bill-state";
import type { OrderLineView } from "../order-taking-state";

afterEach(cleanup);

const BILL: BillView = {
  id: "bill-1",
  orderId: "order-1",
  billNumber: null,
  status: "open",
  subtotalMinor: 73750,
  taxMinor: 3688,
  taxBreakdown: [
    { label: "CGST", ratePercent: 2.5, amountMinor: 1844 },
    { label: "SGST", ratePercent: 2.5, amountMinor: 1844 },
  ],
  discountMinor: null,
  discountReason: null,
  totalMinor: 77438,
  createdAt: "2026-10-12T10:00:00.000Z",
  finalizedAt: null,
  tenders: [],
};

describe("BillSummary - pending discount (restiq-web#369)", () => {
  it("shows CGST/SGST on the discounted value next to the discounted TOTAL", () => {
    render(<BillSummary bill={BILL} lines={[]} currency="INR" originLabel="T4" pendingDiscount={{ amountMinor: 18438, reason: "Regular guest" }} />);
    const summary = screen.getByTestId("bill-summary").textContent ?? "";
    expect(summary).toContain("-₹184.38");
    expect(summary).toContain("CGST (2.5%)₹13.83");
    expect(summary).toContain("SGST (2.5%)₹13.83");
    expect(summary).not.toContain("₹18.44");
    expect(screen.getByTestId("bill-grand-total").textContent).toBe("₹580.78");
  });
});

describe("BillSummary - counter rows with quantity controls (restiq-web#521)", () => {
  const LINE: OrderLineView = {
    id: "line-1",
    addedByStaffId: null,
    addedByStaffName: null,
    itemId: "item-1",
    itemName: "Paneer Butter Masala",
    variantId: null,
    variantName: null,
    quantity: 2,
    unitPriceMinor: 30000,
    lineTotalMinor: 60000,
    modifiers: [],
    components: [],
    note: null,
    sentToKitchen: false,
    comboId: null,
    seatNumber: null,
  };

  it("puts the name on its own line before 44px controls", () => {
    render(<BillSummary bill={BILL} lines={[LINE]} currency="INR" originLabel="Counter" onIncrement={() => {}} onDecrement={() => {}} onRemove={() => {}} />);
    const name = screen.getByTestId("bill-line-name-line-1");
    const minus = screen.getByTestId("bill-line-decrement-line-1");
    expect(name.className).toContain("basis-full");
    expect(name.compareDocumentPosition(minus) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    for (const id of ["bill-line-decrement-line-1", "bill-line-increment-line-1", "bill-line-remove-line-1"]) {
      expect(screen.getByTestId(id).className).toContain("size-11");
      expect(screen.getByTestId(id).className).not.toContain("size-6");
    }
  });

  it("keeps the table layout when the bill has no controls", () => {
    render(<BillSummary bill={BILL} lines={[LINE]} currency="INR" originLabel="T4" />);
    expect(screen.getByTestId("bill-line-line-1").tagName).toBe("TR");
  });
});

describe("BillSummary - status words (restiq-web#568)", () => {
  it("says Open for an open bill and Paid for a finalized one", () => {
    const { unmount } = render(<BillSummary bill={BILL} lines={[]} currency="INR" originLabel="T4" />);
    expect(screen.getByTestId("bill-status").textContent).toBe("Open");
    unmount();
    render(<BillSummary bill={{ ...BILL, status: "finalized" }} lines={[]} currency="INR" originLabel="T4" />);
    expect(screen.getByTestId("bill-status").textContent).toBe("Paid");
  });
});
