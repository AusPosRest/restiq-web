// Integration coverage for K2 (CAP-3, issue #70): per-order consolidation
// and the Waiting-On panel rendering from the real ExpoOrderView shape,
// readiness chips flipping with bump state, and stale-board-on-poll-failure
// (same convention as station-queue-screen.test.tsx).
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { KdsOutletProvider } from "../../kds-outlet-context";
import type { ExpoOrderView, TicketLineView, TicketView } from "../../api";
import { playChime } from "../../kds-sound";
import { ExpoScreen } from "./expo-screen";

vi.mock("../../kds-sound", async (importActual) => ({ ...(await importActual<typeof import("../../kds-sound")>()), playChime: vi.fn() }));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn() }),
}));

const STATIONS = [
  { id: "tandoor", name: "Tandoor", ageingThresholdMinutes: 10 },
  { id: "curry", name: "Curry", ageingThresholdMinutes: 10 },
];

function line(overrides: Partial<TicketLineView>): TicketLineView {
  return {
    id: "l1",
    orderLineId: "ol1",
    itemId: "naan",
    itemName: "Garlic Naan",
    variantName: null,
    quantity: 2,
    seatNumber: null,
    modifiers: [],
    addOnBatch: 0,
    voided: false,
    ...overrides,
  };
}

function ticket(overrides: Partial<TicketView>): TicketView {
  return {
    id: "t1",
    orderId: "order-1",
    stationId: "tandoor",
    stationName: "Tandoor",
    tableLabel: "T4",
    tokenNumber: 1035,
    status: "queued",
    firedAt: "2026-08-29T10:00:00.000Z",
    bumpedAt: null,
    recallCount: 0,
    recalled: false,
    lines: [line({})],
    ...overrides,
  };
}

function twoStationOrder(): ExpoOrderView {
  const tandoorTicket = ticket({ id: "t-tandoor", stationId: "tandoor", stationName: "Tandoor", lines: [line({ id: "l-naan", itemName: "Garlic Naan" })] });
  const curryTicket = ticket({
    id: "t-curry",
    stationId: "curry",
    stationName: "Curry",
    status: "bumped",
    bumpedAt: "2026-08-29T10:01:00.000Z",
    lines: [line({ id: "l-butter-chicken", itemName: "Butter Chicken", itemId: "butter-chicken" })],
  });
  return {
    orderId: "order-1",
    tableLabel: "T4",
    tokenNumber: 1035,
    stations: [
      { stationId: "tandoor", stationName: "Tandoor", ready: false, tickets: [tandoorTicket] },
      { stationId: "curry", stationName: "Curry", ready: true, tickets: [curryTicket] },
    ],
    waitingOn: tandoorTicket.lines,
  };
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

function mockFetch(expoResponder: () => ExpoOrderView[] | "fail") {
  return vi.fn((input: RequestInfo | URL) => {
    const url = String(input);
    if (url.endsWith("/stations")) return Promise.resolve(jsonResponse(STATIONS));
    if (url.includes("/expo")) {
      const result = expoResponder();
      if (result === "fail") return Promise.resolve(jsonResponse({ error: { code: "error", message: "boom" } }, 500));
      return Promise.resolve(jsonResponse(result));
    }
    throw new Error(`Unmocked fetch: ${url}`);
  });
}

function readyOrder(overrides: Partial<ExpoOrderView> = {}): ExpoOrderView {
  const bumped = ticket({ id: "t-ready", status: "bumped", bumpedAt: "2026-08-29T10:03:00.000Z", lines: [line({ id: "l-ready" })] });
  return {
    orderId: "order-1",
    tableLabel: "T4",
    tokenNumber: 1035,
    stations: [{ stationId: "tandoor", stationName: "Tandoor", ready: true, tickets: [bumped] }],
    waitingOn: [],
    kitchenState: "ready",
    servedAt: null,
    ...overrides,
  };
}

/** Like mockFetch, but the served endpoint answers via `serveResponder` (default: ok). */
function mockFetchWithServe(expoResponder: () => ExpoOrderView[], serveResponder: () => Response = () => jsonResponse({})) {
  const inner = mockFetch(expoResponder);
  return vi.fn((input: RequestInfo | URL) => (String(input).includes("/served") ? Promise.resolve(serveResponder()) : inner(input)));
}

function renderScreen() {
  return render(
    <KdsOutletProvider outlet={{ id: "o1", name: "Spice Route" }}>
      <ExpoScreen />
    </KdsOutletProvider>,
  );
}

describe("ExpoScreen", () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date("2026-08-29T10:05:00.000Z"));
  });
  afterEach(() => {
    cleanup();
    window.localStorage.clear();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("consolidates an order's two stations into one row with an item roll-up per station", async () => {
    vi.stubGlobal("fetch", mockFetch(() => [twoStationOrder()]));
    renderScreen();

    await vi.waitFor(() => expect(screen.getByTestId("kds-expo-order-order-1")).toBeTruthy());
    expect(screen.getByTestId("kds-expo-order-order-1-station-tandoor")).toBeTruthy();
    expect(screen.getByTestId("kds-expo-order-order-1-station-curry")).toBeTruthy();
    expect(screen.getByTestId("kds-expo-order-order-1-item-naan:").textContent).toContain("Garlic Naan");
    expect(screen.getByTestId("kds-expo-order-order-1-progress").textContent).toBe("1 of 2 ready");
  });

  it("renders the Waiting-On panel with exactly the not-yet-bumped items", async () => {
    vi.stubGlobal("fetch", mockFetch(() => [twoStationOrder()]));
    renderScreen();

    await vi.waitFor(() => expect(screen.getByTestId("kds-waiting-on-list")).toBeTruthy());
    expect(screen.getByTestId("kds-waiting-on-l-naan")).toBeTruthy();
    expect(screen.queryByTestId("kds-waiting-on-l-butter-chicken")).toBeNull();
  });

  it("flips a station's readiness chip from Cooking to Ready once every ticket at that station is bumped", async () => {
    let curryBumped = false;
    vi.stubGlobal(
      "fetch",
      mockFetch(() => {
        const o = twoStationOrder();
        if (curryBumped) return [o];
        // Before curryBumped: both stations still cooking.
        o.stations[1] = { ...o.stations[1], ready: false, tickets: [{ ...o.stations[1].tickets[0], status: "queued" }] };
        return [o];
      }),
    );
    renderScreen();

    await vi.waitFor(() => expect(screen.getByTestId("kds-expo-order-order-1-station-curry-chip").textContent).toContain("Cooking"));

    curryBumped = true;
    await vi.advanceTimersByTimeAsync(5_000);

    await vi.waitFor(() => expect(screen.getByTestId("kds-expo-order-order-1-station-curry-chip").textContent).toContain("Ready"));
  });

  it("shows the order as fully Ready once every station is bumped", async () => {
    const o = twoStationOrder();
    o.stations[0] = { ...o.stations[0], ready: true, tickets: [{ ...o.stations[0].tickets[0], status: "bumped" }] };
    o.waitingOn = [];
    vi.stubGlobal("fetch", mockFetch(() => [o]));
    renderScreen();

    await vi.waitFor(() => expect(screen.getByTestId("kds-expo-order-order-1").getAttribute("data-ready")).toBe("true"));
    expect(screen.getByTestId("kds-expo-order-order-1-elapsed").textContent).toContain("Ready");
  });

  it("keeps the stale board on screen and shows the reconnecting notice when a poll fails", async () => {
    let succeed = true;
    vi.stubGlobal(
      "fetch",
      mockFetch(() => (succeed ? [twoStationOrder()] : "fail")),
    );
    renderScreen();

    await vi.waitFor(() => expect(screen.getByTestId("kds-expo-order-order-1")).toBeTruthy());

    succeed = false;
    await vi.advanceTimersByTimeAsync(5_000);

    await vi.waitFor(() => expect(screen.getByTestId("kds-reconnecting-notice")).toBeTruthy());
    expect(screen.getByTestId("kds-expo-order-order-1")).toBeTruthy();
  });

  it("shows a calm empty state when there are no open orders", async () => {
    vi.stubGlobal("fetch", mockFetch(() => []));
    renderScreen();

    await vi.waitFor(() => expect(screen.getByTestId("kds-expo-empty")).toBeTruthy());
    expect(screen.getByText("No open orders")).toBeTruthy();
  });

  it("shows the Expo-tab explainer", async () => {
    vi.stubGlobal("fetch", mockFetch(() => []));
    renderScreen();

    await vi.waitFor(() => expect(screen.getByTestId("kds-expo-empty")).toBeTruthy());
    expect(screen.getByTestId("kds-tab-subtitle").textContent).toBe("Everything across stations that's ready to go out");
  });

  it("puts a fully ready order under Ready to serve with a SERVE button and cooking orders under Cooking (#282)", async () => {
    vi.stubGlobal("fetch", mockFetchWithServe(() => [readyOrder(), { ...twoStationOrder(), orderId: "order-2" }]));
    renderScreen();

    const readySection = await vi.waitFor(() => screen.getByTestId("kds-expo-ready"));
    expect(within(readySection).getByTestId("kds-expo-order-order-1")).toBeTruthy();
    expect(within(readySection).getByTestId("kds-expo-order-order-1-serve")).toBeTruthy();
    const cookingSection = screen.getByTestId("kds-expo-cooking");
    expect(within(cookingSection).getByTestId("kds-expo-order-order-2")).toBeTruthy();
    expect(screen.queryByTestId("kds-expo-order-order-2-serve")).toBeNull();
  });

  it("SERVE takes the order off the board at once and calls the served endpoint (#282)", async () => {
    let served = false;
    const inner = mockFetchWithServe(() => (served ? [readyOrder({ kitchenState: "served" })] : [readyOrder()]));
    const fetchMock = vi.fn((input: RequestInfo | URL) => {
      if (String(input).includes("/served")) served = true;
      return inner(input);
    });
    vi.stubGlobal("fetch", fetchMock);
    renderScreen();

    await vi.waitFor(() => expect(screen.getByTestId("kds-expo-order-order-1-serve")).toBeTruthy());
    fireEvent.click(screen.getByTestId("kds-expo-order-order-1-serve"));
    expect(screen.queryByTestId("kds-expo-order-order-1")).toBeNull();
    await vi.waitFor(() => expect(fetchMock.mock.calls.some(([url]) => String(url).endsWith("/pos/api/orders/order-1/served"))).toBe(true));
  });

  it("does not show served orders (#282)", async () => {
    vi.stubGlobal("fetch", mockFetchWithServe(() => [readyOrder({ kitchenState: "served", servedAt: "2026-08-29T10:04:00.000Z" })]));
    renderScreen();

    await vi.waitFor(() => expect(screen.getByTestId("kds-expo-empty")).toBeTruthy());
    expect(screen.queryByTestId("kds-expo-order-order-1")).toBeNull();
  });

  it("puts the order back with its error when the serve keeps failing (#282)", async () => {
    vi.stubGlobal("fetch", mockFetchWithServe(() => [readyOrder()], () => jsonResponse({ error: { code: "error", message: "boom" } }, 500)));
    renderScreen();

    await vi.waitFor(() => expect(screen.getByTestId("kds-expo-order-order-1-serve")).toBeTruthy());
    fireEvent.click(screen.getByTestId("kds-expo-order-order-1-serve"));
    expect(screen.queryByTestId("kds-expo-order-order-1")).toBeNull();

    await vi.advanceTimersByTimeAsync(2_500);
    await vi.waitFor(() => expect(screen.getByTestId("kds-expo-order-order-1-error").textContent).toContain("boom"));
  });

  it("chimes when an order becomes ready after the first load, not for ones already ready (#282)", async () => {
    vi.mocked(playChime).mockClear();
    let board = [readyOrder({ orderId: "order-1" }), { ...twoStationOrder(), orderId: "order-2" }];
    vi.stubGlobal("fetch", mockFetchWithServe(() => board));
    renderScreen();

    await vi.waitFor(() => expect(screen.getByTestId("kds-expo-order-order-2")).toBeTruthy());
    expect(playChime).not.toHaveBeenCalled();

    board = [readyOrder({ orderId: "order-1" }), readyOrder({ orderId: "order-2" })];
    await vi.advanceTimersByTimeAsync(5_000);
    await vi.waitFor(() => expect(playChime).toHaveBeenCalledTimes(1));
  });

  it("shows the cook's per-item marks from the station screens (#288)", async () => {
    window.localStorage.setItem("restiq.kds.line-progress.tandoor", JSON.stringify({ "l-naan": "cooking" }));
    window.localStorage.setItem("restiq.kds.line-progress.curry", JSON.stringify({ "l-butter-chicken": "done" }));
    vi.stubGlobal("fetch", mockFetch(() => [twoStationOrder()]));
    renderScreen();

    await vi.waitFor(() => expect(screen.getByTestId("kds-expo-order-order-1-item-naan:-progress")).toBeTruthy());
    expect(screen.getByTestId("kds-expo-order-order-1-item-naan:-progress").textContent).toContain("COOKING");
    expect(screen.getByTestId("kds-expo-order-order-1-item-butter-chicken:-progress").textContent).toContain("DONE");
    // One item still cooking, so the order isn't claiming to be finished.
    expect(screen.queryByTestId("kds-expo-order-order-1-items-done")).toBeNull();
  });

  it("says so once every item on the order is marked done (#288)", async () => {
    window.localStorage.setItem("restiq.kds.line-progress.tandoor", JSON.stringify({ "l-naan": "done", "l-butter-chicken": "done" }));
    vi.stubGlobal("fetch", mockFetch(() => [twoStationOrder()]));
    renderScreen();

    await vi.waitFor(() => expect(screen.getByTestId("kds-expo-order-order-1-items-done").textContent).toContain("All items done"));
  });
});
