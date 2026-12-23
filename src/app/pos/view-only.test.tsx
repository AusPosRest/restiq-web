// restiq-web#610: the app build without the server - what was loaded last, view only. Runs as the
// app build like app-build.test.tsx; the hosted build's side is in src/lib/server-link.test.tsx.
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.hoisted(() => {
  vi.stubEnv("NEXT_PUBLIC_DIRECT_API", "1");
  vi.stubEnv("NEXT_PUBLIC_API_URL", "https://api.example.test");
});

const push = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: push, push }),
  usePathname: () => "/pos/table-map/",
  useSearchParams: () => new URLSearchParams(""),
}));

import { API_UNREACHABLE_MESSAGE, showingSavedMessage, VIEW_ONLY_MESSAGE } from "@/lib/api-messages";
import { LAST_LOADED_MAX_AGE_MS } from "@/lib/last-loaded";
import { posSignOut, saveStoredPosSession } from "@/lib/pos-stored-session";
import { checkServer, isServerDown, reportServer } from "@/lib/server-link";
import { lastLoadedFrom } from "@/lib/till-api";
import { StationQueueScreen } from "../kds/(shell)/station/station-queue-screen";
import { kdsApi } from "../kds/api";
import { KdsOutletProvider } from "../kds/kds-outlet-context";
import { clearStoredDevice } from "../device/device-state";
import { posApi, PosApiError } from "./api";
import { CounterView } from "./counter/counter-view";
import { saveCounterOrderId, readCounterOrderId } from "./counter/counter-session";
import { BillSettleView } from "./orders/[orderId]/settle/bill-settle-view";
import { OrderTakingView } from "./orders/[orderId]/order-taking-view";
import { PosSessionProvider } from "./pos-session";
import { TableMap } from "./table-map/table-map";
import { clearTerminalBinding } from "./terminal-binding";

const API = "https://api.example.test";
const encode = (claims: object) => `header.${btoa(JSON.stringify(claims))}.signature`;
const inAnHour = () => Math.floor(Date.now() / 1000) + 3600;

function signIn({ tenantId = "t1", outletId = "o1", staffId = "s1", exp = inAnHour() } = {}) {
  saveStoredPosSession({ token: encode({ tenantId, outletId, sub: staffId, exp }), staff: { id: staffId, name: "Priya" }, outlet: { id: outletId, name: "Spice Route" } });
}

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

const MENU = {
  currency: "AUD",
  categories: [{ id: "c1", name: "Mains", sortOrder: 0 }],
  items: [{ id: "i1", categoryId: "c1", name: "Dosa", shortName: "Dosa", photoUrl: "data:image/jpeg;base64,AAAA", available: true, priceMinor: 1200, variants: [], modifierGroups: [] }],
};
const line = (id: string, quantity = 1) => ({
  id, orderId: "ord-1", itemId: "i1", variantId: null, quantity, unitPriceMinor: 1200, seatNumber: null, addedByStaffId: "s1", addedByStaffName: "Priya",
  guestId: null, guestName: "Asha Guest", modifiers: [], note: null, sentToKitchen: false,
});
const ORDER = { id: "ord-1", outletId: "o1", tableId: "tb1", tableLabel: "T1", ownerId: "s1", ownerName: "Priya", status: "open", tokenNumber: null, lines: [line("l1")] };
const TABLES = [
  { tableId: "tb1", floorId: "f1", floorName: "Ground", label: "T1", seatCapacity: 4, status: "occupied", orderId: "ord-1", ownerId: "s1", ownerName: "Priya" },
  { tableId: "tb2", floorId: "f1", floorName: "Ground", label: "T2", seatCapacity: 4, status: "empty", orderId: null, ownerId: null },
];
const TICKET = {
  id: "k1", orderId: "ord-1", stationId: "st1", stationName: "Hot", tableLabel: "T1", tokenNumber: null, status: "queued", firedAt: new Date().toISOString(), bumpedAt: null,
  recallCount: 0, recalled: false,
  lines: [{ id: "kl1", orderLineId: "l1", itemId: "i1", itemName: "Dosa", variantName: null, quantity: 1, seatNumber: null, modifiers: [], addOnBatch: 0, voided: false }],
};

/** The API, by "METHOD path". Anything not listed answers 404, as the cloud does for hub/status. */
let routes: Record<string, () => Response>;
let reachable: boolean;
const fetchMock = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>();
const sent = (method: string) => fetchMock.mock.calls.filter(([, init]) => (init?.method ?? "GET") === method).map(([url]) => url.slice(API.length));
const savedKeys = () => Object.keys(window.localStorage).filter((key) => key.startsWith("pos:last-loaded"));
const failure = (request: Promise<unknown>) => request.then(() => { throw new Error("expected a failure"); }, (error: unknown) => error as PosApiError);

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  window.history.replaceState(null, "", "/pos/table-map/");
  reachable = true;
  routes = {
    "GET /pos/v1/menu": () => json(200, MENU),
    "GET /pos/v1/outlets/o1/table-map": () => json(200, TABLES),
    "GET /pos/v1/orders/ord-1": () => json(200, ORDER),
    "GET /kitchen/v1/outlets/o1/stations": () => json(200, [{ id: "st1", name: "Hot", ageingThresholdMinutes: 10 }]),
    "GET /kitchen/v1/outlets/o1/stations/st1/queue": () => json(200, [TICKET]),
  };
  fetchMock.mockReset();
  fetchMock.mockImplementation((url, init) => {
    if (!reachable) return Promise.reject(new TypeError("Failed to fetch"));
    return Promise.resolve(routes[`${init?.method ?? "GET"} ${url.slice(API.length)}`]?.() ?? json(404, { error: { code: "not_found", message: "Not found" } }));
  });
  vi.stubGlobal("fetch", fetchMock);
  signIn();
});

afterEach(() => {
  cleanup();
  reportServer(true);
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  push.mockReset();
});

describe("remembering reads", () => {
  it("hands over the last answer, with its time, when no answer comes", async () => {
    const before = Date.now();
    await posApi("orders/ord-1");
    reachable = false;
    const error = await failure(posApi("orders/ord-1"));
    expect(error).toMatchObject({ status: 0, message: API_UNREACHABLE_MESSAGE });
    expect(lastLoadedFrom<typeof ORDER>(error)?.value.lines).toHaveLength(1);
    expect(lastLoadedFrom(error)?.savedAt).toBeGreaterThanOrEqual(before);
  });

  it("does the same for a gateway's own error page, which is not the API's answer", async () => {
    await posApi("menu");
    routes["GET /pos/v1/menu"] = () => new Response("<html>Bad Gateway</html>", { status: 502 });
    expect(lastLoadedFrom(await failure(posApi("menu")))).not.toBeNull();
    expect(isServerDown()).toBe(true);
  });

  it.each([401, 403, 404, 500, 503])("does not for a %i the API answered itself", async (status) => {
    await posApi("menu");
    routes["GET /pos/v1/menu"] = () => json(status, { error: { code: "refused", message: "No" } });
    const error = await failure(posApi("menu"));
    expect(error).toMatchObject({ status, message: "No" });
    expect(lastLoadedFrom(error)).toBeNull();
    expect(isServerDown()).toBe(false);
  });

  it("gives up on a connection that hangs, but only when there is something to show", async () => {
    const timeout = vi.spyOn(AbortSignal, "timeout");
    await posApi("menu");
    expect(timeout).not.toHaveBeenCalled();
    await posApi("menu");
    expect(timeout).toHaveBeenCalledTimes(1);
  });

  it("never keeps bills, payments, shifts or attendance", async () => {
    for (const path of ["bills/b1", "bills/b1/invoice", "outlets/o1/payments", "shifts/current?outletId=o1", "outlets/o1/attendance", "payment-intents/p1"]) {
      routes[`GET /pos/v1/${path}`] = () => json(200, { id: "x" });
      await posApi(path);
    }
    expect(savedKeys()).toEqual([]);
  });

  it("leaves the token, guest names and inline photos out of what it saves", async () => {
    await posApi("orders/ord-1");
    await posApi("menu");
    const saved = savedKeys().map((key) => window.localStorage.getItem(key)).join();
    expect(saved).toContain("Dosa");
    expect(saved).not.toMatch(/Asha Guest|guestId|data:image|signature/);
  });

  it("keeps the order a change returned, so reopening the app shows the item just added", async () => {
    await posApi("orders/ord-1");
    routes["POST /pos/v1/orders/ord-1/lines"] = () => json(201, { ...ORDER, lines: [line("l1"), line("l2")] });
    await posApi("orders/ord-1/lines", { method: "POST", body: "{}" });
    reachable = false;
    expect(lastLoadedFrom<typeof ORDER>(await failure(posApi("orders/ord-1")))?.value.lines).toHaveLength(2);
  });

  it("starts over instead of failing when storage is full", async () => {
    await posApi("menu");
    const setItem = Storage.prototype.setItem;
    let full = true;
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (this: Storage, key: string, value: string) {
      if (full) {
        full = false;
        throw new DOMException("full", "QuotaExceededError");
      }
      setItem.call(this, key, value);
    });
    await expect(posApi("orders/ord-1")).resolves.toMatchObject({ id: "ord-1" });
    expect(savedKeys()).toEqual(["pos:last-loaded:1:/pos/v1/orders/ord-1"]);
  });
});

describe("whose data it is", () => {
  async function savedMenuFor(next: () => void) {
    await posApi("menu");
    expect(savedKeys()).toHaveLength(1);
    next();
    reachable = false;
    return lastLoadedFrom(await failure(posApi("menu")));
  }

  // Written straight to storage: a normal sign-in already deletes what the last person had.
  const swapSession = (claims: { tenantId?: string; outletId?: string; staffId?: string; exp?: number }) => () => {
    const { tenantId = "t1", outletId = "o1", staffId = "s1", exp = inAnHour() } = claims;
    window.localStorage.setItem("pos:session", JSON.stringify({ token: encode({ tenantId, outletId, sub: staffId, exp }), staff: { id: staffId, name: "X" }, outlet: { id: outletId, name: "Y" } }));
  };

  it("is there for the same person", async () => {
    expect(await savedMenuFor(swapSession({}))).not.toBeNull();
  });

  it.each([
    ["restaurant", { tenantId: "t2" }],
    ["outlet", { outletId: "o2" }],
    ["staff member", { staffId: "s2" }],
  ])("is not shown to another %s", async (_who, claims) => {
    expect(await savedMenuFor(swapSession(claims))).toBeNull();
  });

  it("is not shown once the sign-in itself has expired", async () => {
    expect(await savedMenuFor(swapSession({ exp: Math.floor(Date.now() / 1000) - 60 }))).toBeNull();
  });

  it("is not shown after 12 hours", async () => {
    signIn({ exp: inAnHour() + 24 * 3600 });
    const now = Date.now();
    expect(await savedMenuFor(() => vi.spyOn(Date, "now").mockReturnValue(now + LAST_LOADED_MAX_AGE_MS + 60_000))).toBeNull();
    expect(savedKeys()).toEqual([]);
  });

  it.each([
    ["signing out, Lock and Clock out (posSignOut)", () => posSignOut()],
    ["the next sign-in", () => signIn({ staffId: "s2" })],
    ["unlinking on the PIN pad", () => clearTerminalBinding()],
    ["un-enrolling the device", () => clearStoredDevice()],
  ])("is deleted by %s", async (_name, end) => {
    await posApi("menu");
    await kdsApi("outlets/o1/stations");
    expect(savedKeys()).toHaveLength(2);
    await end();
    expect(savedKeys()).toEqual([]);
  });

  it("is deleted when the API says the session is over", async () => {
    await posApi("menu");
    vi.stubGlobal("location", { pathname: "/pos/table-map/", search: "", assign: vi.fn(), href: "http://localhost/pos/table-map/" });
    routes["GET /pos/v1/tenant"] = () => json(401, { error: { code: "session_revoked", message: "Over" } });
    await failure(posApi("tenant"));
    expect(savedKeys()).toEqual([]);
  });

  it("is deleted when the app is opened with an expired sign-in", async () => {
    await posApi("menu");
    swapSession({ exp: Math.floor(Date.now() / 1000) - 60 })();
    render(<PosSessionProvider initial={null}><p>screen</p></PosSessionProvider>);
    await waitFor(() => expect(savedKeys()).toEqual([]));
  });

  it("drops an answer that lands after the sign-out", async () => {
    let land: (res: Response) => void = () => undefined;
    fetchMock.mockImplementationOnce(() => new Promise((resolve) => (land = resolve)));
    const request = posApi("menu");
    saveStoredPosSession(null);
    land(json(200, MENU));
    await request;
    expect(savedKeys()).toEqual([]);
  });
});

describe("changes while the server cannot be reached", () => {
  it("refuses them in plain words, sends nothing, and sends nothing later either", async () => {
    reachable = false;
    await failure(posApi("menu"));
    fetchMock.mockClear();
    for (const [path, method] of [["outlets/o1/tables/tb2/order", "POST"], ["orders/ord-1/lines", "POST"], ["orders/ord-1/status", "PATCH"], ["bills/b1/finalize", "POST"], ["orders/ord-1", "DELETE"]]) {
      expect(await failure(posApi(path, { method }))).toMatchObject({ message: VIEW_ONLY_MESSAGE, status: 0 });
    }
    expect((await failure(kdsApi("tickets/k1/bump", { method: "POST" }))).message).toBe(VIEW_ONLY_MESSAGE);
    expect(fetchMock).not.toHaveBeenCalled();
    reachable = true;
    await act(checkServer);
    expect(isServerDown()).toBe(false);
    expect([...sent("POST"), ...sent("PATCH"), ...sent("DELETE")]).toEqual([]);
  });

  it("one lost change does not lock a till whose server still answers", async () => {
    fetchMock.mockImplementationOnce(() => Promise.reject(new TypeError("Failed to fetch")));
    expect((await failure(posApi("orders/ord-1/lines", { method: "POST" }))).message).toBe(API_UNREACHABLE_MESSAGE);
    await waitFor(() => expect(sent("GET")).toEqual(["/pos/v1/hub/status"]));
    expect(isServerDown()).toBe(false);
  });
});

describe("the screens", () => {
  const tableMap = () => <TableMap outletId="o1" currentStaffId="s1" currentStaffName="Priya" />;
  const order = () => <OrderTakingView orderId="ord-1" currentStaffId="s1" />;
  const notice = () => screen.queryByTestId("pos-saved-data-notice");

  /** Loads a screen, then closes the app and loses the server. */
  async function loadThenClose(ui: React.ReactElement, testId: string) {
    render(ui);
    await screen.findByTestId(testId);
    expect(notice()).toBeNull();
    cleanup();
    reachable = false;
  }

  it("table map: opens without the server, says so with the time, and only lets you look", async () => {
    await loadThenClose(tableMap(), "table-map");
    render(tableMap());
    await screen.findByTestId("table-map");
    expect(notice()?.getAttribute("role")).toBe("status");
    expect(notice()?.textContent).toMatch(/^Can't reach the server\. Showing what was loaded at \d{1,2}:\d{2} (am|pm)\. View only until it's back\.$/);
    expect(screen.getByTestId("pos-header-status").textContent).toBe("Can't reach server");
    await userEvent.click(screen.getByTestId("table-tile-tb2"));
    expect(screen.getByTestId("table-map-action-error").textContent).toContain(VIEW_ONLY_MESSAGE);
    expect(sent("POST")).toEqual([]);
    await userEvent.click(screen.getByTestId("table-tile-tb1"));
    expect(push).toHaveBeenCalledWith("/pos/orders?orderId=ord-1");
  });

  it("table map: live data takes over by itself when the server answers again", async () => {
    await loadThenClose(tableMap(), "table-map");
    render(tableMap());
    await screen.findByTestId("pos-saved-data-notice");
    routes["GET /pos/v1/outlets/o1/table-map"] = () => json(200, [...TABLES, { ...TABLES[1], tableId: "tb3", label: "T3" }]);
    reachable = true;
    await act(checkServer);
    await screen.findByTestId("table-tile-tb3");
    expect(notice()).toBeNull();
    expect(screen.getByTestId("pos-header-status").textContent).toBe("Online");
  });

  it("table map: a refusal after the connection returns shows as one, not as old tables", async () => {
    await loadThenClose(tableMap(), "table-map");
    render(tableMap());
    await screen.findByTestId("pos-saved-data-notice");
    routes["GET /pos/v1/outlets/o1/table-map"] = () => json(403, { error: { code: "forbidden", message: "No" } });
    reachable = true;
    await act(checkServer);
    await screen.findByTestId("table-map-error");
  });

  it("table map: with nothing saved it is the plain error, as before", async () => {
    reachable = false;
    render(tableMap());
    await screen.findByTestId("table-map-error");
    expect(notice()).toBeNull();
  });

  it("order: shows the order and menu with every change and Pay off, then the live order", async () => {
    await loadThenClose(order(), "order-taking-view");
    render(order());
    await screen.findByTestId("order-line-l1");
    expect(notice()).not.toBeNull();
    expect((screen.getByTestId("send-to-kitchen") as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByTestId("go-to-settle") as HTMLButtonElement).disabled).toBe(true);
    expect(screen.queryByTestId("order-line-increment-l1")).toBeNull();
    expect(screen.queryByTestId("order-line-remove-l1")).toBeNull();
    await userEvent.click(screen.getByTestId("item-tile-i1"));
    expect([...sent("POST"), ...sent("PATCH")]).toEqual([]);

    routes["GET /pos/v1/orders/ord-1"] = () => json(200, { ...ORDER, lines: [line("l1", 3)] });
    reachable = true;
    await act(checkServer);
    await waitFor(() => expect(screen.getByTestId("order-line-qty-l1").textContent).toBe("3"));
    expect(notice()).toBeNull();
    expect((screen.getByTestId("send-to-kitchen") as HTMLButtonElement).disabled).toBe(false);
  });

  it("order: losing the server on an open order keeps the item just added on screen", async () => {
    render(order());
    await screen.findByTestId("order-line-l1");
    routes["PATCH /pos/v1/orders/ord-1/lines/l1"] = () => json(200, { ...ORDER, lines: [line("l1", 2)] });
    await userEvent.click(screen.getByTestId("item-tile-i1"));
    await waitFor(() => expect(screen.getByTestId("order-line-qty-l1").textContent).toBe("2"));
    act(() => reportServer(false));
    expect(notice()).not.toBeNull();
    expect(screen.getByTestId("order-line-qty-l1").textContent).toContain("2");
  });

  it("counter: shows the menu, starts nothing, and does not forget the order in progress", async () => {
    const counter = <CounterView outletId="o1" currentStaffId="s1" currentStaffName="Priya" />;
    await posApi("menu");
    saveCounterOrderId("s1", "ord-1");
    reachable = false;
    render(counter);
    await screen.findByTestId("item-tile-i1");
    expect(notice()).not.toBeNull();
    await userEvent.click(screen.getByTestId("item-tile-i1"));
    expect(screen.getByTestId("counter-action-error").textContent).toContain(VIEW_ONLY_MESSAGE);
    expect(sent("POST")).toEqual([]);
    expect(readCounterOrderId("s1")).toBe("ord-1");
  });

  it("counter: a failed menu refresh after an outage does not blank a sale that was loaded live", async () => {
    routes["GET /pos/v1/shifts/current?outletId=o1"] = () => json(200, { id: "sh1", outletId: "o1", openedAt: "", floatMinor: 0, cashMovements: [] });
    render(<CounterView outletId="o1" currentStaffId="s1" currentStaffName="Priya" />);
    await screen.findByTestId("item-tile-i1");
    act(() => reportServer(false));
    expect(notice()).not.toBeNull();
    routes["GET /pos/v1/menu"] = () => json(500, { error: { code: "internal", message: "Oops" } });
    await act(checkServer);
    await waitFor(() => expect(notice()).toBeNull());
    expect(screen.getByTestId("counter-view")).toBeTruthy();
  });

  it("paying: stays on the plain error although the menu and order are saved", async () => {
    await posApi("menu");
    await posApi("orders/ord-1");
    reachable = false;
    render(<BillSettleView orderId="ord-1" />);
    await screen.findByTestId("bill-settle-error");
    expect(notice()).toBeNull();
  });

  it("kitchen: shows the saved tickets with the time and the bump button off, then live ones", async () => {
    const kitchen = <KdsOutletProvider outlet={{ id: "o1", name: "Spice Route" }}><StationQueueScreen stationId="st1" /></KdsOutletProvider>;
    render(kitchen);
    await screen.findByTestId("kds-ticket-k1");
    cleanup();
    reachable = false;
    const { savedAt } = lastLoadedFrom(await failure(kdsApi("outlets/o1/stations/st1/queue")))!;
    render(kitchen);
    await screen.findByTestId("kds-ticket-k1");
    expect(screen.getByTestId("kds-reconnecting-notice").textContent).toBe(showingSavedMessage(savedAt));
    expect(screen.getByTestId("kds-header-title").textContent).toBe("Hot");
    expect((screen.getByTestId("kds-ticket-k1-bump") as HTMLButtonElement).disabled).toBe(true);
    reachable = true;
    await act(checkServer);
    expect((screen.getByTestId("kds-ticket-k1-bump") as HTMLButtonElement).disabled).toBe(false);
  });
});
