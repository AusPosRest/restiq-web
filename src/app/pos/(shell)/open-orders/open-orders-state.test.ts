import { describe, expect, it } from "vitest";
import {
  ABANDONED_AFTER_MINUTES,
  deriveOrigin,
  elapsedLabel,
  filterByTab,
  isAbandoned,
  isOwnOrder,
  originRef,
  serverLabel,
  summarize,
  tabCounts,
  toOpenOrderEntry,
  type OpenOrderEntry,
  type RawOpenOrder,
} from "./open-orders-state";

function order(overrides: Partial<OpenOrderEntry> = {}): OpenOrderEntry {
  return {
    id: "order-1",
    origin: "dine_in",
    tableLabel: "T9",
    ownerStaffId: "staff-priya",
    ownerName: "Priya",
    tokenNumber: null,
    guestNames: [],
    kitchenState: null,
    status: "open",
    openedAt: new Date().toISOString(),
    itemCount: 0,
    totalMinor: 0,
    ...overrides,
  };
}

/** Shaped like the real backend's `OrderView`: ownerName, source and tokenNumber are all real fields. */
function rawOrder(overrides: Partial<RawOpenOrder> = {}): RawOpenOrder {
  return {
    id: "order-1",
    tableId: "table-9",
    tableLabel: "T9",
    ownerId: "staff-priya",
    ownerName: "Priya",
    status: "open",
    createdAt: new Date().toISOString(),
    lines: [],
    ...overrides,
  };
}

describe("deriveOrigin", () => {
  it("is kiosk when source is kiosk", () => {
    expect(deriveOrigin(rawOrder({ source: "kiosk", tableId: null }))).toBe("kiosk");
  });

  it("is qr when source is qr", () => {
    expect(deriveOrigin(rawOrder({ source: "qr", tableId: "table-9" }))).toBe("qr");
  });

  it("is dine_in when there's a table and no special source", () => {
    expect(deriveOrigin(rawOrder({ tableId: "table-9" }))).toBe("dine_in");
  });

  it("is counter when there's no table and no special source", () => {
    expect(deriveOrigin(rawOrder({ tableId: null }))).toBe("counter");
  });

  it("falls back to the table-vs-token split for an unknown future source string, with a table", () => {
    expect(deriveOrigin(rawOrder({ source: "phone-order", tableId: "table-9" }))).toBe("dine_in");
  });

  it("falls back to the table-vs-token split for an unknown future source string, without a table", () => {
    expect(deriveOrigin(rawOrder({ source: "phone-order", tableId: null }))).toBe("counter");
  });
});

describe("toOpenOrderEntry", () => {
  it("maps a dine-in order using the real tableLabel, never the raw table id (regression for #96)", () => {
    const entry = toOpenOrderEntry(rawOrder({ tableId: "table-9", tableLabel: "T9" }));
    expect(entry.origin).toBe("dine_in");
    expect(entry.tableLabel).toBe("T9");
  });

  it("falls back to the raw table id only if tableLabel is somehow missing, never the other way round", () => {
    const entry = toOpenOrderEntry(rawOrder({ tableId: "table-9", tableLabel: null }));
    expect(entry.tableLabel).toBe("table-9");
  });

  it("maps a counter order (null tableId, no source) with no table label", () => {
    const entry = toOpenOrderEntry(rawOrder({ tableId: null, tableLabel: null }));
    expect(entry.origin).toBe("counter");
    expect(entry.tableLabel).toBeNull();
  });

  it("carries the raw owner id and name through unchanged", () => {
    const entry = toOpenOrderEntry(rawOrder({ ownerId: "staff-priya", ownerName: "Priya" }));
    expect(entry.ownerStaffId).toBe("staff-priya");
    expect(entry.ownerName).toBe("Priya");
  });

  it("is unowned when ownerId is null (guest QR/kiosk order)", () => {
    const entry = toOpenOrderEntry(rawOrder({ ownerId: null, ownerName: null }));
    expect(entry.ownerStaffId).toBeNull();
  });

  it("defaults tokenNumber and kitchenState to null when the backend omits them", () => {
    const entry = toOpenOrderEntry(rawOrder({}));
    expect(entry.tokenNumber).toBeNull();
    expect(entry.kitchenState).toBeNull();
  });

  it("carries tokenNumber and kitchenState through when present", () => {
    const entry = toOpenOrderEntry(rawOrder({ tokenNumber: 12, kitchenState: "cooking" }));
    expect(entry.tokenNumber).toBe(12);
    expect(entry.kitchenState).toBe("cooking");
  });

  it("collects distinct, non-empty line guest names in first-seen order", () => {
    const entry = toOpenOrderEntry(
      rawOrder({
        lines: [
          { quantity: 1, unitPriceMinor: 100, modifiers: [], guestName: "Amy" },
          { quantity: 1, unitPriceMinor: 100, modifiers: [], guestName: null },
          { quantity: 1, unitPriceMinor: 100, modifiers: [], guestName: "Ben" },
          { quantity: 1, unitPriceMinor: 100, modifiers: [], guestName: "Amy" },
        ],
      }),
    );
    expect(entry.guestNames).toEqual(["Amy", "Ben"]);
  });

  it("has no guest names when no line carries one", () => {
    expect(toOpenOrderEntry(rawOrder({ lines: [{ quantity: 1, unitPriceMinor: 100, modifiers: [] }] })).guestNames).toEqual([]);
  });

  it("sums line quantities into itemCount, zero (not null) when there are no lines", () => {
    expect(toOpenOrderEntry(rawOrder({ lines: [] })).itemCount).toBe(0);
    expect(
      toOpenOrderEntry(
        rawOrder({
          lines: [
            { quantity: 2, unitPriceMinor: 10000, modifiers: [] },
            { quantity: 1, unitPriceMinor: 5000, modifiers: [] },
          ],
        }),
      ).itemCount,
    ).toBe(3);
  });

  it("sums quantity * (unitPriceMinor + modifiers) into totalMinor", () => {
    const entry = toOpenOrderEntry(
      rawOrder({
        lines: [
          { quantity: 2, unitPriceMinor: 10000, modifiers: [{ priceMinor: 2000 }] },
          { quantity: 1, unitPriceMinor: 5000, modifiers: [] },
        ],
      }),
    );
    expect(entry.totalMinor).toBe(2 * (10000 + 2000) + 5000);
  });
});

describe("isOwnOrder", () => {
  it("is true when the order's owner matches the current staff id", () => {
    expect(isOwnOrder(order({ ownerStaffId: "staff-me" }), "staff-me")).toBe(true);
  });

  it("is false for someone else's order", () => {
    expect(isOwnOrder(order({ ownerStaffId: "staff-priya" }), "staff-me")).toBe(false);
  });

  it("is false, never a coincidental match, when the order has no owner at all", () => {
    expect(isOwnOrder(order({ ownerStaffId: null }), "staff-me")).toBe(false);
  });
});

describe("originRef", () => {
  it("labels a dine-in order with its table", () => {
    expect(originRef(order({ origin: "dine_in", tableLabel: "T9" }))).toBe("Table T9");
  });

  it("labels a QR order with its table too", () => {
    expect(originRef(order({ origin: "qr", tableLabel: "T4" }))).toBe("Table T4");
  });

  it("labels a counter order by its token", () => {
    expect(originRef(order({ origin: "counter", tokenNumber: 5 }))).toBe("Token 5");
  });

  it("falls back to plain Counter with no token yet", () => {
    expect(originRef(order({ origin: "counter", tokenNumber: null }))).toBe("Counter");
  });

  it("labels a kiosk order by its token", () => {
    expect(originRef(order({ origin: "kiosk", tokenNumber: 12 }))).toBe("Kiosk 12");
  });

  it("falls back to plain Kiosk with no token yet", () => {
    expect(originRef(order({ origin: "kiosk", tokenNumber: null }))).toBe("Kiosk");
  });
});

describe("serverLabel", () => {
  it('is "You" for the signed-in staff\'s own order', () => {
    expect(serverLabel(order({ ownerStaffId: "staff-me", ownerName: "Me" }), "staff-me")).toBe("You");
  });

  it('is "Unclaimed" when nobody owns the order', () => {
    expect(serverLabel(order({ ownerStaffId: null, ownerName: null }), "staff-me")).toBe("Unclaimed");
  });

  it("is the real name for someone else's order", () => {
    expect(serverLabel(order({ ownerStaffId: "staff-priya", ownerName: "Priya" }), "staff-me")).toBe("Priya");
  });

  it('never shows the raw staff id - falls back to "Staff" if the name is somehow missing', () => {
    const label = serverLabel(order({ ownerStaffId: "staff-priya", ownerName: null }), "staff-me");
    expect(label).toBe("Staff");
    expect(label).not.toContain("staff-priya");
  });
});

describe("elapsedLabel", () => {
  const now = new Date("2026-08-25T12:00:00.000Z");

  it("renders minutes under an hour", () => {
    expect(elapsedLabel(new Date("2026-08-25T11:52:00.000Z").toISOString(), now)).toBe("8m");
  });

  it("renders whole hours with no remainder", () => {
    expect(elapsedLabel(new Date("2026-08-25T10:00:00.000Z").toISOString(), now)).toBe("2h");
  });

  it("renders hours and minutes together", () => {
    expect(elapsedLabel(new Date("2026-08-25T09:45:00.000Z").toISOString(), now)).toBe("2h 15m");
  });

  it("never goes negative for a future timestamp (clock skew)", () => {
    expect(elapsedLabel(new Date("2026-08-25T12:05:00.000Z").toISOString(), now)).toBe("0m");
  });

  it("switches to days at 24h, dropping the hour form", () => {
    expect(elapsedLabel(new Date("2026-08-24T12:00:00.000Z").toISOString(), now)).toBe("1d");
  });

  it("renders whole days with no remainder", () => {
    expect(elapsedLabel(new Date("2026-08-15T12:00:00.000Z").toISOString(), now)).toBe("10d");
  });

  it("renders days and hours together", () => {
    expect(elapsedLabel(new Date("2026-08-15T02:00:00.000Z").toISOString(), now)).toBe("10d 10h");
  });

  it("stays in hour form one minute short of a day", () => {
    expect(elapsedLabel(new Date("2026-08-24T12:01:00.000Z").toISOString(), now)).toBe("23h 59m");
  });
});

describe("isAbandoned", () => {
  const now = new Date("2026-08-25T12:00:00.000Z");

  it("is true for an empty open order opened exactly the threshold ago", () => {
    const openedAt = new Date(now.getTime() - ABANDONED_AFTER_MINUTES * 60000).toISOString();
    expect(isAbandoned(order({ status: "open", itemCount: 0, openedAt }), now)).toBe(true);
  });

  it("is false one minute short of the threshold", () => {
    const openedAt = new Date(now.getTime() - (ABANDONED_AFTER_MINUTES - 1) * 60000).toISOString();
    expect(isAbandoned(order({ status: "open", itemCount: 0, openedAt }), now)).toBe(false);
  });

  it("is false once the order has items, no matter how old", () => {
    const openedAt = new Date(now.getTime() - ABANDONED_AFTER_MINUTES * 2 * 60000).toISOString();
    expect(isAbandoned(order({ status: "open", itemCount: 3, openedAt }), now)).toBe(false);
  });

  it("is false once it's been sent to the kitchen, no matter how old", () => {
    const openedAt = new Date(now.getTime() - ABANDONED_AFTER_MINUTES * 2 * 60000).toISOString();
    expect(isAbandoned(order({ status: "sent", itemCount: 0, openedAt }), now)).toBe(false);
  });
});

describe("filterByTab", () => {
  const orders = [
    order({ id: "d", origin: "dine_in" }),
    order({ id: "c", origin: "counter" }),
    order({ id: "q", origin: "qr" }),
    order({ id: "k", origin: "kiosk" }),
  ];

  it("returns every order for the all tab", () => {
    expect(filterByTab(orders, "all").map((o) => o.id)).toEqual(["d", "c", "q", "k"]);
  });

  it("returns only the matching origin for a specific tab", () => {
    expect(filterByTab(orders, "qr").map((o) => o.id)).toEqual(["q"]);
  });
});

describe("tabCounts", () => {
  it("counts every origin plus the all total", () => {
    const orders = [order({ id: "d1", origin: "dine_in" }), order({ id: "d2", origin: "dine_in" }), order({ id: "c", origin: "counter" })];
    expect(tabCounts(orders)).toEqual({ all: 3, dine_in: 2, counter: 1, qr: 0, kiosk: 0 });
  });

  it("is all zero for an empty list", () => {
    expect(tabCounts([])).toEqual({ all: 0, dine_in: 0, counter: 0, qr: 0, kiosk: 0 });
  });
});

describe("summarize", () => {
  it("sums totals across every order", () => {
    const orders = [order({ totalMinor: 100000 }), order({ id: "order-2", totalMinor: 50000 })];
    expect(summarize(orders)).toEqual({ count: 2, totalMinor: 150000 });
  });

  it("handles an empty list as a true zero, not a missing value", () => {
    expect(summarize([])).toEqual({ count: 0, totalMinor: 0 });
  });
});
