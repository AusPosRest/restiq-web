import { describe, expect, it } from "vitest";
import {
  canConfirmSelection,
  canSendToKitchen,
  computeOrderTotalMinor,
  withLineQuantity,
  computeUnitTotalMinor,
  emptyModifierSelection,
  filterMenuItems,
  formatPriceMinor,
  isGroupSatisfied,
  modifierGroupBadgeLabel,
  orderOriginLabel,
  resolveSelectedModifiers,
  resolveUnitPriceMinor,
  toggleModifier,
  toOrderLineView,
  toOrderView,
  variantSatisfied,
  type ModifierSelection,
  type OrderLineView,
  type OrderView,
  type PosMenuItemView,
  type PosMenuView,
  type RawOrder,
  type RawOrderLine,
} from "./order-taking-state";

const SPICE_GROUP = {
  id: "g-spice",
  name: "Spice Level",
  minSelections: 1,
  maxSelections: 1,
  modifiers: [
    { id: "m-mild", name: "Mild", priceMinor: 0 },
    { id: "m-medium", name: "Medium", priceMinor: 0 },
  ],
};

const ADDONS_GROUP = {
  id: "g-addons",
  name: "Add-ons",
  minSelections: 0,
  maxSelections: 3,
  modifiers: [
    { id: "m-chutney", name: "Extra Mint Chutney", priceMinor: 2000 },
    { id: "m-onion", name: "Onion Salad", priceMinor: 3000 },
    { id: "m-butter", name: "Butter", priceMinor: 1500 },
    { id: "m-cheese", name: "Cheese", priceMinor: 4000 },
  ],
};

const PANEER_TIKKA: PosMenuItemView = {
  id: "item-paneer",
  categoryId: "cat-tandoor",
  name: "Paneer Tikka",
  shortName: "Paneer Tikka",
  available: true,
  priceMinor: null,
  variants: [
    { id: "v-half", name: "Half", priceMinor: 34000 },
    { id: "v-full", name: "Full", priceMinor: 56000 },
  ],
  modifierGroups: [SPICE_GROUP, ADDONS_GROUP],
};

const BUTTER_NAAN: PosMenuItemView = {
  id: "item-naan",
  categoryId: "cat-breads",
  name: "Butter Naan",
  shortName: "Butter Naan",
  available: true,
  priceMinor: 14000,
  variants: [],
  modifierGroups: [],
};

describe("formatPriceMinor", () => {
  it("renders whole-currency-unit amounts, no decimals", () => {
    expect(formatPriceMinor(34000)).toBe("₹340");
    expect(formatPriceMinor(0)).toBe("₹0");
  });

  it("falls back to the currency code for an unknown symbol", () => {
    expect(formatPriceMinor(500, "AUD")).toBe("AUD 5");
  });
});

describe("filterMenuItems", () => {
  const items = [PANEER_TIKKA, BUTTER_NAAN];

  it("filters by the active category when the search query is empty", () => {
    expect(filterMenuItems(items, "cat-breads", "")).toEqual([BUTTER_NAAN]);
  });

  it("searches across every category once a query is typed, ignoring the active tab", () => {
    expect(filterMenuItems(items, "cat-breads", "paneer")).toEqual([PANEER_TIKKA]);
  });

  it("search is case-insensitive", () => {
    expect(filterMenuItems(items, null, "PANEER")).toEqual([PANEER_TIKKA]);
  });
});

describe("modifierGroupBadgeLabel", () => {
  it("labels a required exact-count group", () => {
    expect(modifierGroupBadgeLabel({ minSelections: 1, maxSelections: 1 })).toBe("Required · choose 1");
  });

  it("labels an optional up-to group", () => {
    expect(modifierGroupBadgeLabel({ minSelections: 0, maxSelections: 3 })).toBe("Optional · up to 3");
  });

  it("labels a required range group", () => {
    expect(modifierGroupBadgeLabel({ minSelections: 1, maxSelections: 2 })).toBe("Required · choose 1-2");
  });
});

describe("toggleModifier", () => {
  it("single-select groups (max <= 1) replace the prior selection", () => {
    expect(toggleModifier(["m-mild"], "m-medium", 1)).toEqual(["m-medium"]);
  });

  it("multi-select groups add up to the cap", () => {
    expect(toggleModifier(["m-chutney"], "m-onion", 3)).toEqual(["m-chutney", "m-onion"]);
  });

  it("multi-select groups ignore a tap past the cap", () => {
    expect(toggleModifier(["m-chutney", "m-onion", "m-butter"], "m-cheese", 3)).toEqual(["m-chutney", "m-onion", "m-butter"]);
  });

  it("removes an already-selected chip regardless of the cap", () => {
    expect(toggleModifier(["m-chutney", "m-onion"], "m-chutney", 3)).toEqual(["m-onion"]);
  });
});

describe("isGroupSatisfied / variantSatisfied / canConfirmSelection", () => {
  it("a required group with nothing selected is unsatisfied", () => {
    expect(isGroupSatisfied(SPICE_GROUP, [])).toBe(false);
  });

  it("a required group with exactly min selected is satisfied", () => {
    expect(isGroupSatisfied(SPICE_GROUP, ["m-mild"])).toBe(true);
  });

  it("an optional group with nothing selected is satisfied", () => {
    expect(isGroupSatisfied(ADDONS_GROUP, [])).toBe(true);
  });

  it("an item with variants is unsatisfied until one is chosen", () => {
    expect(variantSatisfied(PANEER_TIKKA, null)).toBe(false);
    expect(variantSatisfied(PANEER_TIKKA, "v-half")).toBe(true);
  });

  it("an item with no variants is always variant-satisfied", () => {
    expect(variantSatisfied(BUTTER_NAAN, null)).toBe(true);
  });

  it("blocks confirm until the required spice group is satisfied, even with a variant chosen", () => {
    const selection = emptyModifierSelection(PANEER_TIKKA);
    expect(canConfirmSelection(PANEER_TIKKA, selection, "v-half")).toBe(false);
  });

  it("blocks confirm until a variant is chosen, even with every modifier group satisfied", () => {
    const selection: ModifierSelection = { "g-spice": ["m-mild"], "g-addons": [] };
    expect(canConfirmSelection(PANEER_TIKKA, selection, null)).toBe(false);
  });

  it("allows confirm once the variant and every required group are satisfied", () => {
    const selection: ModifierSelection = { "g-spice": ["m-mild"], "g-addons": ["m-chutney"] };
    expect(canConfirmSelection(PANEER_TIKKA, selection, "v-half")).toBe(true);
  });

  it("an item with no modifier groups and no variants is always confirmable", () => {
    expect(canConfirmSelection(BUTTER_NAAN, emptyModifierSelection(BUTTER_NAAN), null)).toBe(true);
  });
});

describe("price resolution", () => {
  it("resolves the chosen variant's price for a varianted item", () => {
    expect(resolveUnitPriceMinor(PANEER_TIKKA, "v-full")).toBe(56000);
  });

  it("resolves 0 when a varianted item has no variant chosen yet", () => {
    expect(resolveUnitPriceMinor(PANEER_TIKKA, null)).toBe(0);
  });

  it("resolves the base price for an unvaried item", () => {
    expect(resolveUnitPriceMinor(BUTTER_NAAN, null)).toBe(14000);
  });

  it("collects the selected modifiers across every group, in each group's own defined modifier order", () => {
    const selection: ModifierSelection = { "g-spice": ["m-medium"], "g-addons": ["m-cheese", "m-butter"] };
    expect(resolveSelectedModifiers(PANEER_TIKKA, selection).map((m) => m.id)).toEqual(["m-medium", "m-butter", "m-cheese"]);
  });

  it("sums the unit price and every selected modifier's price", () => {
    const modifiers = [
      { id: "m-medium", name: "Medium", priceMinor: 0 },
      { id: "m-cheese", name: "Cheese", priceMinor: 4000 },
    ];
    expect(computeUnitTotalMinor(34000, modifiers)).toBe(38000);
  });
});

describe("computeOrderTotalMinor", () => {
  it("sums every line's total", () => {
    const lines: Pick<OrderLineView, "lineTotalMinor">[] = [{ lineTotalMinor: 14000 }, { lineTotalMinor: 76000 }];
    expect(computeOrderTotalMinor(lines as OrderLineView[])).toBe(90000);
  });

  it("is 0 for an empty order", () => {
    expect(computeOrderTotalMinor([])).toBe(0);
  });
});

// --- Send-to-kitchen gate. Product decision (2026-09-02, restiq-web#120):
// seats no longer gate this - `seatNumber` is optional metadata only, so
// an order with unseated (or entirely unseated) lines can still be sent.

function lineWithSeat(seatNumber: number | null): Pick<OrderLineView, "seatNumber"> {
  return { seatNumber };
}

describe("canSendToKitchen", () => {
  it("blocks an order with no lines - nothing to send", () => {
    expect(canSendToKitchen({ lines: [], status: "open" })).toBe(false);
  });

  it("allows an order with unseated lines - seats no longer gate send", () => {
    const lines = [lineWithSeat(1), lineWithSeat(null)] as OrderLineView[];
    expect(canSendToKitchen({ lines, status: "open" })).toBe(true);
  });

  it("allows an order where every line is unseated", () => {
    const lines = [lineWithSeat(null), lineWithSeat(null)] as OrderLineView[];
    expect(canSendToKitchen({ lines, status: "open" })).toBe(true);
  });

  it("blocks an order that has already been sent to the kitchen", () => {
    const lines = [lineWithSeat(1)] as OrderLineView[];
    expect(canSendToKitchen({ lines, status: "sent" })).toBe(false);
  });
});

// --- RECONCILED (restiq-web#61): mapping the real restiq-backend wire
// shapes (RawOrder/RawOrderLine, orders.dtos.ts's OrderView/OrderLineView)
// into this screen's display shapes.

const MENU_FOR_MAPPING: Pick<PosMenuView, "items"> = {
  items: [
    {
      id: "item-paneer",
      categoryId: "cat-tandoor",
      name: "Paneer Tikka",
      shortName: "Paneer Tikka",
      available: true,
      priceMinor: null,
      variants: [{ id: "v-half", name: "Half", priceMinor: 34000 }],
      modifierGroups: [],
    },
  ],
};

function rawLine(overrides: Partial<RawOrderLine> = {}): RawOrderLine {
  return {
    id: "line-1",
    orderId: "order-1",
    itemId: "item-paneer",
    variantId: "v-half",
    quantity: 2,
    unitPriceMinor: 34000,
    seatNumber: null,
    addedByStaffId: "staff-1",
    createdAt: "2026-08-24T14:22:00.000Z",
    modifiers: [{ id: "olm-1", modifierId: "m-medium", name: "Medium", priceMinor: 0 }],
    ...overrides,
  };
}

function rawOrder(overrides: Partial<RawOrder> = {}): RawOrder {
  return {
    id: "order-1",
    tenantId: "tenant-1",
    outletId: "outlet-1",
    tableId: "table-4",
    tableLabel: "T4",
    ownerId: "staff-1",
    status: "open",
    tokenNumber: null,
    createdAt: "2026-08-24T14:00:00.000Z",
    updatedAt: "2026-08-24T14:22:00.000Z",
    lines: [],
    ...overrides,
  };
}

describe("toOrderLineView", () => {
  it("joins itemId/variantId against the menu for real display names", () => {
    const line = toOrderLineView(rawLine(), MENU_FOR_MAPPING);
    expect(line.itemName).toBe("Paneer Tikka");
    expect(line.variantName).toBe("Half");
  });

  it("falls back to the raw id when the item isn't in the loaded menu - never a fabricated name", () => {
    const line = toOrderLineView(rawLine({ itemId: "item-deleted", variantId: null }), MENU_FOR_MAPPING);
    expect(line.itemName).toBe("item-deleted");
    expect(line.variantName).toBeNull();
  });

  it("falls back to raw ids with no menu given at all", () => {
    const line = toOrderLineView(rawLine());
    expect(line.itemName).toBe("item-paneer");
    expect(line.variantName).toBe("v-half");
  });

  it("derives lineTotalMinor via computeUnitTotalMinor, not a wire field", () => {
    const line = toOrderLineView(rawLine({ quantity: 2, unitPriceMinor: 34000, modifiers: [{ id: "olm-1", modifierId: "m", name: "Medium", priceMinor: 0 }] }));
    expect(line.lineTotalMinor).toBe(68000);
  });

  it("carries the raw addedByStaffId through untouched - no name-lookup endpoint exists server-side", () => {
    const line = toOrderLineView(rawLine({ addedByStaffId: "staff-9" }));
    expect(line.addedByStaffId).toBe("staff-9");
  });
});

describe("toOrderView", () => {
  it("maps every real field and derives totalMinor from the mapped lines", () => {
    const order = toOrderView(rawOrder({ lines: [rawLine({ quantity: 1 })] }), MENU_FOR_MAPPING);
    expect(order).toMatchObject({ id: "order-1", tableId: "table-4", tableLabel: "T4", status: "open", ownerStaffName: "staff-1", tokenNumber: null });
    expect(order.totalMinor).toBe(34000);
  });

  it("carries a null tableId/tableLabel through for a CAP-6 counter order, never a fabricated id", () => {
    const order = toOrderView(rawOrder({ tableId: null, tableLabel: null }));
    expect(order.tableId).toBeNull();
    expect(order.tableLabel).toBeNull();
  });
});

describe("orderOriginLabel", () => {
  it("labels a table order by its real tableLabel, never the raw table id (regression for #96)", () => {
    expect(orderOriginLabel({ tableId: "table-4", tableLabel: "T4" })).toBe("Table T4");
  });

  it("falls back to the raw table id only if tableLabel is somehow missing, never the other way round", () => {
    expect(orderOriginLabel({ tableId: "table-4", tableLabel: null })).toBe("Table table-4");
  });

  it("labels a counter order (null tableId)", () => {
    expect(orderOriginLabel({ tableId: null, tableLabel: null })).toBe("Counter");
  });
});

describe("combo lines on an order (restiq-web#264)", () => {
  it("folds a combo's picks into one line priced with their extra charges", () => {
    const base = { orderId: "o1", seatNumber: null, addedByStaffId: "s1", createdAt: "2026-09-19T00:00:00Z", modifiers: [] };
    const view = toOrderView(
      {
        id: "o1",
        tenantId: "t",
        outletId: "out",
        tableId: "tbl",
        tableLabel: "T4",
        ownerId: "s1",
        status: "open",
        tokenNumber: null,
        createdAt: "2026-09-19T00:00:00Z",
        updatedAt: "2026-09-19T00:00:00Z",
        lines: [
          { ...base, id: "p", itemId: null, variantId: null, comboId: "thali", comboName: "Thali Meal", parentLineId: null, quantity: 2, unitPriceMinor: 34900 },
          { ...base, id: "c1", itemId: "naan", variantId: null, parentLineId: "p", quantity: 4, unitPriceMinor: 0 },
          { ...base, id: "c2", itemId: "lassi", variantId: null, parentLineId: "p", quantity: 2, unitPriceMinor: 3000, modifiers: [{ id: "m", modifierId: "m", name: "Less sugar", priceMinor: 0 }] },
          { ...base, id: "x", itemId: "naan", variantId: null, quantity: 1, unitPriceMinor: 9000 },
        ],
      },
      { items: [
        { id: "naan", categoryId: "c", name: "Garlic naan", shortName: "N", available: true, priceMinor: 9000, variants: [], modifierGroups: [] },
        { id: "lassi", categoryId: "c", name: "Mango lassi", shortName: "L", available: true, priceMinor: 12000, variants: [], modifierGroups: [] },
      ] },
    );
    expect(view.lines.map((l) => l.id)).toEqual(["p", "x"]);
    expect(view.lines[0]).toMatchObject({ itemName: "Thali Meal", comboId: "thali", quantity: 2, lineTotalMinor: 2 * 34900 + 2 * 3000, components: ["2× Garlic naan", "Mango lassi (Less sugar)"] });
    expect(view.totalMinor).toBe(2 * 34900 + 2 * 3000 + 9000);
  });
});

describe("withLineQuantity (issue #278)", () => {
  const order = {
    id: "o1",
    lines: [
      { id: "a", quantity: 2, lineTotalMinor: 28000 },
      { id: "b", quantity: 1, lineTotalMinor: 9000 },
    ],
    totalMinor: 37000,
  } as unknown as OrderView;

  it("rescales the line and the order total", () => {
    const next = withLineQuantity(order, "a", 3);
    expect(next.lines[0]).toMatchObject({ quantity: 3, lineTotalMinor: 42000 });
    expect(next.totalMinor).toBe(51000);
  });

  it("removes the line at zero and leaves the other lines alone", () => {
    const next = withLineQuantity(order, "a", 0);
    expect(next.lines.map((line) => line.id)).toEqual(["b"]);
    expect(next.totalMinor).toBe(9000);
  });
});
