import { describe, expect, it } from "vitest";
import {
  AGED_AFTER_MINUTES,
  buildAttention,
  buildFloorTiles,
  filterTiles,
  formatElapsed,
  needsAction,
  type FloorTile,
  type RawFloorOrder,
} from "./live-floor-state";
import type { TableMapEntry } from "./table-map-state";

const NOW = Date.parse("2026-09-19T12:00:00.000Z");

function isoMinutesAgo(minutes: number): string {
  return new Date(NOW - minutes * 60_000).toISOString();
}

function table(overrides: Partial<TableMapEntry> = {}): TableMapEntry {
  return {
    id: "t1",
    floorId: "f1",
    floorName: "Ground Floor",
    label: "T1",
    seatCapacity: 4,
    status: "empty",
    order: null,
    ...overrides,
  };
}

function floorOrder(overrides: Partial<RawFloorOrder> = {}): RawFloorOrder {
  return {
    id: "order-1",
    tableId: "t1",
    tableLabel: "T1",
    ownerId: "staff-me",
    status: "open",
    createdAt: isoMinutesAgo(5),
    lines: [],
    ...overrides,
  };
}

describe("formatElapsed", () => {
  it("rounds down and shows minutes under an hour", () => {
    expect(formatElapsed(12)).toBe("12 min");
    expect(formatElapsed(0)).toBe("0 min");
    expect(formatElapsed(59.9)).toBe("59 min");
  });

  it("switches to hours at 60, padding the minutes", () => {
    expect(formatElapsed(60)).toBe("1 h 00");
    expect(formatElapsed(74)).toBe("1 h 14");
    expect(formatElapsed(120)).toBe("2 h 00");
  });
});

describe("buildFloorTiles", () => {
  it("marks a table with no order available", () => {
    const [tile] = buildFloorTiles([table()], [], "staff-me", NOW);
    expect(tile).toMatchObject({ state: "available", orderId: null, ownerId: null, isMine: false, itemCount: 0, totalMinor: null, elapsedMinutes: null, aged: false });
  });

  it("treats occupied-without-detail (table.order set, no matching open order) as open with no totals, not in_kitchen", () => {
    const t = table({ status: "occupied", order: { id: "order-9", ownerStaffId: "staff-priya" } });
    const [tile] = buildFloorTiles([t], [], "staff-me", NOW);
    expect(tile).toMatchObject({ state: "open", orderId: "order-9", ownerId: "staff-priya", isMine: false, totalMinor: null, itemCount: 0, elapsedMinutes: null });
  });

  it("ignores counter orders (tableId null)", () => {
    const counter = floorOrder({ id: "order-c", tableId: null });
    const [tile] = buildFloorTiles([table()], [counter], "staff-me", NOW);
    expect(tile.state).toBe("available");
  });

  it("picks the oldest of several matching open orders for a table", () => {
    const older = floorOrder({ id: "order-old", createdAt: isoMinutesAgo(30) });
    const newer = floorOrder({ id: "order-new", createdAt: isoMinutesAgo(5) });
    const [tile] = buildFloorTiles([table()], [newer, older], "staff-me", NOW);
    expect(tile.orderId).toBe("order-old");
  });

  it("isMine reflects ownerId vs currentStaffId", () => {
    const mine = buildFloorTiles([table()], [floorOrder({ ownerId: "staff-me" })], "staff-me", NOW)[0];
    const theirs = buildFloorTiles([table()], [floorOrder({ ownerId: "staff-priya" })], "staff-me", NOW)[0];
    expect(mine.isMine).toBe(true);
    expect(theirs.isMine).toBe(false);
  });

  it("elapsed is aged at 60 minutes but not 59", () => {
    const at59 = buildFloorTiles([table()], [floorOrder({ createdAt: isoMinutesAgo(59) })], "staff-me", NOW)[0];
    const at60 = buildFloorTiles([table()], [floorOrder({ createdAt: isoMinutesAgo(60) })], "staff-me", NOW)[0];
    expect(at59.elapsedMinutes).toBe(59);
    expect(at59.aged).toBe(false);
    expect(at60.elapsedMinutes).toBe(60);
    expect(at60.aged).toBe(true);
    expect(AGED_AFTER_MINUTES).toBe(60);
  });

  it("sums itemCount and totalMinor from lines, including modifiers", () => {
    const order = floorOrder({
      lines: [
        { quantity: 2, unitPriceMinor: 500, modifiers: [{ priceMinor: 100 }] },
        { quantity: 1, unitPriceMinor: 300, modifiers: [] },
      ],
    });
    const [tile] = buildFloorTiles([table()], [order], "staff-me", NOW);
    expect(tile.itemCount).toBe(3);
    // (500+100)*2 + 300*1 = 1500
    expect(tile.totalMinor).toBe(1500);
  });

  describe("state precedence", () => {
    it("ownerId null -> unclaimed, even if kitchenState says ready", () => {
      const order = floorOrder({ ownerId: null, kitchenState: "ready" });
      expect(buildFloorTiles([table()], [order], "staff-me", NOW)[0].state).toBe("unclaimed");
    });

    it("kitchenState ready -> ready", () => {
      const order = floorOrder({ kitchenState: "ready" });
      expect(buildFloorTiles([table()], [order], "staff-me", NOW)[0].state).toBe("ready");
    });

    it("kitchenState cooking -> in_kitchen", () => {
      const order = floorOrder({ kitchenState: "cooking" });
      expect(buildFloorTiles([table()], [order], "staff-me", NOW)[0].state).toBe("in_kitchen");
    });

    it("kitchenState served -> served", () => {
      const order = floorOrder({ kitchenState: "served" });
      expect(buildFloorTiles([table()], [order], "staff-me", NOW)[0].state).toBe("served");
    });

    it("no usable kitchenState, status sent -> in_kitchen", () => {
      const order = floorOrder({ status: "sent" });
      expect(buildFloorTiles([table()], [order], "staff-me", NOW)[0].state).toBe("in_kitchen");
    });

    it("no order-detail signal at all -> open", () => {
      const order = floorOrder({ status: "open" });
      expect(buildFloorTiles([table()], [order], "staff-me", NOW)[0].state).toBe("open");
    });
  });
});

describe("needsAction", () => {
  function tile(overrides: Partial<FloorTile> = {}): FloorTile {
    return {
      table: table(),
      state: "available",
      orderId: null,
      ownerId: null,
      isMine: false,
      openedAt: null,
      elapsedMinutes: null,
      aged: false,
      itemCount: 0,
      totalMinor: null,
      ...overrides,
    };
  }

  it("true for ready", () => expect(needsAction(tile({ state: "ready" }))).toBe(true));
  it("true for unclaimed", () => expect(needsAction(tile({ state: "unclaimed" }))).toBe(true));
  it("true for aged", () => expect(needsAction(tile({ state: "in_kitchen", aged: true }))).toBe(true));
  it("false otherwise", () => expect(needsAction(tile({ state: "open" }))).toBe(false));
});

describe("filterTiles", () => {
  const t1 = table({ id: "t1", label: "T1", floorId: "f1" });
  const t2 = table({ id: "t2", label: "T2", floorId: "f2" });
  const tiles = buildFloorTiles(
    [t1, t2],
    [floorOrder({ id: "order-1", tableId: "t1", ownerId: "staff-me" }), floorOrder({ id: "order-2", tableId: "t2", ownerId: null })],
    "staff-me",
    NOW,
  );

  it("floorId null keeps every floor", () => {
    expect(filterTiles(tiles, { filter: "all", floorId: null, query: "" })).toHaveLength(2);
  });

  it("floorId filters to that floor only", () => {
    const result = filterTiles(tiles, { filter: "all", floorId: "f1", query: "" });
    expect(result.map((t) => t.table.id)).toEqual(["t1"]);
  });

  it("mine keeps only tiles where isMine", () => {
    const result = filterTiles(tiles, { filter: "mine", floorId: null, query: "" });
    expect(result.map((t) => t.table.id)).toEqual(["t1"]);
  });

  it("needs_action keeps only tiles needsAction flags", () => {
    const result = filterTiles(tiles, { filter: "needs_action", floorId: null, query: "" });
    expect(result.map((t) => t.table.id)).toEqual(["t2"]);
  });

  it("query is a case-insensitive substring of the label, empty matches all", () => {
    expect(filterTiles(tiles, { filter: "all", floorId: null, query: "t2" }).map((t) => t.table.id)).toEqual(["t2"]);
    expect(filterTiles(tiles, { filter: "all", floorId: null, query: "" })).toHaveLength(2);
  });

  it("preserves order", () => {
    expect(filterTiles(tiles, { filter: "all", floorId: null, query: "" }).map((t) => t.table.id)).toEqual(["t1", "t2"]);
  });
});

describe("buildAttention", () => {
  it("orders ready first, then unclaimed, then aged (longest elapsed first)", () => {
    const tables = [
      table({ id: "t-ready", label: "T-Ready" }),
      table({ id: "t-unclaimed", label: "T-Unclaimed" }),
      table({ id: "t-aged-short", label: "T-Aged-Short" }),
      table({ id: "t-aged-long", label: "T-Aged-Long" }),
    ];
    const orders = [
      floorOrder({ id: "order-ready", tableId: "t-ready", kitchenState: "ready" }),
      floorOrder({ id: "order-unclaimed", tableId: "t-unclaimed", ownerId: null }),
      floorOrder({ id: "order-aged-short", tableId: "t-aged-short", createdAt: isoMinutesAgo(61) }),
      floorOrder({ id: "order-aged-long", tableId: "t-aged-long", createdAt: isoMinutesAgo(200) }),
    ];
    const tiles = buildFloorTiles(tables, orders, "staff-me", NOW);
    const attention = buildAttention(tiles);
    expect(attention.map((a) => a.kind)).toEqual(["ready", "unclaimed", "aged", "aged"]);
    expect(attention.map((a) => a.tableId)).toEqual(["t-ready", "t-unclaimed", "t-aged-long", "t-aged-short"]);
  });

  it("yields at most one item per tile, ready beating aged", () => {
    const t = table({ id: "t1", label: "T1" });
    const order = floorOrder({ id: "order-1", tableId: "t1", kitchenState: "ready", createdAt: isoMinutesAgo(200) });
    const [tile] = buildFloorTiles([t], [order], "staff-me", NOW);
    expect(tile.aged).toBe(true);
    expect(buildAttention([tile])).toHaveLength(1);
    expect(buildAttention([tile])[0].kind).toBe("ready");
  });

  it("skips tiles with no orderId", () => {
    expect(buildAttention(buildFloorTiles([table()], [], "staff-me", NOW))).toEqual([]);
  });

  it("formats the right text and action per kind", () => {
    const tables = [table({ id: "t-ready", label: "T-Ready" }), table({ id: "t-unclaimed", label: "T-Unclaimed" }), table({ id: "t-aged", label: "T-Aged" })];
    const orders = [
      floorOrder({ id: "order-ready", tableId: "t-ready", kitchenState: "ready" }),
      floorOrder({ id: "order-unclaimed", tableId: "t-unclaimed", ownerId: null }),
      floorOrder({ id: "order-aged", tableId: "t-aged", createdAt: isoMinutesAgo(74) }),
    ];
    const attention = buildAttention(buildFloorTiles(tables, orders, "staff-me", NOW));
    expect(attention).toEqual([
      { kind: "ready", tableId: "t-ready", orderId: "order-ready", text: "T-Ready food ready", actionLabel: "Serve" },
      { kind: "unclaimed", tableId: "t-unclaimed", orderId: "order-unclaimed", text: "T-Unclaimed QR order", actionLabel: "Take over" },
      { kind: "aged", tableId: "t-aged", orderId: "order-aged", text: "T-Aged open 1 h 14", actionLabel: "Check" },
    ]);
  });
});
