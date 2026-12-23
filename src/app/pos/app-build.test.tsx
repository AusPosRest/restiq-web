// restiq-web#608: the app build (NEXT_PUBLIC_DIRECT_API=1) - a static export with no server, so
// the browser calls the API itself with a stored bearer token and guards its own pages. Every
// other test file runs as the hosted build; this one switches the mode on before anything loads.
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.hoisted(() => {
  vi.stubEnv("NEXT_PUBLIC_DIRECT_API", "1");
  vi.stubEnv("NEXT_PUBLIC_API_URL", "https://api.example.test");
});

const replace = vi.fn();
let pathname = "/pos/table-map/";
let search = "";
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace, push: replace }),
  usePathname: () => pathname,
  useSearchParams: () => new URLSearchParams(search),
}));

import { TenantTestBadge } from "@/components/tenant-test-badge";
import { TILL_NOT_LINKED_MESSAGE } from "@/lib/api-messages";
import { posAuthHeaders, posSignOut, saveStoredPosSession } from "@/lib/pos-stored-session";
import { appStartPath } from "../device/app-start";
import { DeviceScreen } from "../device/device-screen";
import { writeStoredDevice, type DeviceView } from "../device/device-state";
import { kdsApi } from "../kds/api";
import { posApi } from "./api";
import { PinPad } from "./login/pin-pad";
import { PosSessionProvider, usePosSession } from "./pos-session";

const API = "https://api.example.test";
const fakeToken = (exp: number) => `header.${btoa(JSON.stringify({ exp }))}.signature`;
const LIVE = fakeToken(Math.floor(Date.now() / 1000) + 3600);
const EXPIRED = fakeToken(Math.floor(Date.now() / 1000) - 60);
const PRIYA = { staff: { id: "s1", name: "Priya" }, outlet: { id: "o1", name: "Spice Route" } };

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

function stubFetch(response: () => Response = () => jsonResponse(200, {})) {
  const fetchMock = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(() => Promise.resolve(response()));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

/** The page the browser is on: next/navigation for the components, window.location for the guard and session-ended. */
function onPage(path: string, query = "") {
  pathname = path;
  window.history.replaceState(null, "", `${path}${query}`);
}

function Screen() {
  const session = usePosSession();
  return <p data-testid="screen">{session ? session.staff.name : "nobody"}</p>;
}

function renderGuarded() {
  return render(
    <PosSessionProvider initial={null}>
      <Screen />
    </PosSessionProvider>,
  );
}

beforeEach(() => {
  replace.mockReset();
  search = "";
  window.localStorage.clear();
  window.sessionStorage.clear();
  onPage("/pos/table-map/");
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  window.history.replaceState(null, "", "/");
});

describe("app build: the stored session", () => {
  it("keeps the token with the staff and outlet, and sends it as a bearer header", () => {
    saveStoredPosSession({ ...PRIYA, token: LIVE });
    expect(JSON.parse(window.localStorage.getItem("pos:session") ?? "null")).toEqual({ ...PRIYA, token: LIVE });
    expect(posAuthHeaders()).toEqual({ authorization: `Bearer ${LIVE}` });
  });

  it("sends no header when nobody is signed in", () => {
    expect(posAuthHeaders()).toEqual({});
  });

  it("signs out at the API with the token, then forgets the session", async () => {
    saveStoredPosSession({ ...PRIYA, token: LIVE });
    const fetchMock = stubFetch(() => new Response(null, { status: 204 }));
    await posSignOut();
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`${API}/pos/v1/auth/logout`);
    expect(init?.method).toBe("POST");
    expect(init?.headers).toEqual({ authorization: `Bearer ${LIVE}` });
    expect(window.localStorage.getItem("pos:session")).toBeNull();
  });

  it("forgets the session even when the API cannot be reached", async () => {
    saveStoredPosSession({ ...PRIYA, token: LIVE });
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
    await posSignOut();
    expect(window.localStorage.getItem("pos:session")).toBeNull();
  });
});

describe("app build: the request helpers call the API directly", () => {
  beforeEach(() => saveStoredPosSession({ ...PRIYA, token: LIVE }));

  it("posApi goes to /pos/v1 with the bearer token", async () => {
    const fetchMock = stubFetch(() => jsonResponse(200, { ok: true }));
    await expect(posApi("orders/o1/lines", { method: "POST", body: "{}" })).resolves.toEqual({ ok: true });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`${API}/pos/v1/orders/o1/lines`);
    expect(init?.method).toBe("POST");
    expect(init?.headers).toEqual({ "content-type": "application/json", authorization: `Bearer ${LIVE}` });
  });

  it("kdsApi goes to /kitchen/v1 with the bearer token", async () => {
    const fetchMock = stubFetch(() => jsonResponse(200, []));
    await kdsApi("outlets/o1/stations");
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`${API}/kitchen/v1/outlets/o1/stations`);
    expect(init?.headers).toEqual({ "content-type": "application/json", authorization: `Bearer ${LIVE}` });
  });

  it("the test badge asks the API itself", async () => {
    const fetchMock = stubFetch(() => jsonResponse(200, { testMode: true }));
    render(<TenantTestBadge endpoint="/pos/api/tenant" testId="badge" />);
    expect(await screen.findByTestId("badge")).toBeTruthy();
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`${API}/pos/v1/tenant`);
    expect(init?.headers).toEqual({ authorization: `Bearer ${LIVE}` });
  });

  it("an ended session goes to the PIN pad's folder address, with the page to come back to", async () => {
    const assign = vi.fn();
    vi.stubGlobal("location", { pathname: "/pos/orders/settle/", search: "?orderId=o1", assign, href: "http://localhost/pos/orders/settle/?orderId=o1" });
    stubFetch(() => jsonResponse(401, { error: { code: "session_revoked", message: "nope" } }));
    await expect(posApi("menu")).rejects.toThrow("This session has ended");
    expect(assign).toHaveBeenCalledWith(`/pos/login/?next=${encodeURIComponent("/pos/orders/settle?orderId=o1")}&expired=1`);
  });

  it("a refused request on the PIN pad itself (the heartbeat before sign-in) goes nowhere", async () => {
    const assign = vi.fn();
    vi.stubGlobal("location", { pathname: "/pos/login/", search: "", assign, href: "http://localhost/pos/login/" });
    stubFetch(() => jsonResponse(401, { error: { code: "unauthorized", message: "nope" } }));
    await expect(posApi("devices/d1/heartbeat", { method: "POST" })).rejects.toThrow();
    expect(assign).not.toHaveBeenCalled();
  });
});

describe("app build: the session guard (no src/proxy.ts in front of a static export)", () => {
  it("sends a signed-out visit to the PIN pad with the page to come back to, and renders nothing of the screen", async () => {
    onPage("/pos/table-map/", "?x=1");
    renderGuarded();
    await waitFor(() => expect(replace).toHaveBeenCalledWith(`/pos/login?next=${encodeURIComponent("/pos/table-map?x=1")}`));
    expect(screen.queryByTestId("screen")).toBeNull();
  });

  it("guards the kitchen display the same way", async () => {
    onPage("/kds/");
    renderGuarded();
    await waitFor(() => expect(replace).toHaveBeenCalledWith(`/pos/login?next=${encodeURIComponent("/kds")}`));
  });

  it("sends an expired session to the PIN pad with the expired notice", async () => {
    saveStoredPosSession({ ...PRIYA, token: EXPIRED });
    renderGuarded();
    await waitFor(() => expect(replace).toHaveBeenCalledWith(`/pos/login?next=${encodeURIComponent("/pos/table-map")}&expired=1`));
    expect(screen.queryByTestId("screen")).toBeNull();
  });

  it("treats a stored value that is not a session as signed out", async () => {
    window.localStorage.setItem("pos:session", "{broken");
    renderGuarded();
    await waitFor(() => expect(replace).toHaveBeenCalledWith(`/pos/login?next=${encodeURIComponent("/pos/table-map")}`));
  });

  it("leaves the PIN pad alone when signed out", async () => {
    onPage("/pos/login/");
    renderGuarded();
    expect(await screen.findByTestId("screen")).toHaveProperty("textContent", "nobody");
    expect(replace).not.toHaveBeenCalled();
  });

  it("shows the screen, with who is signed in, for a live session", async () => {
    saveStoredPosSession({ ...PRIYA, token: LIVE });
    renderGuarded();
    expect(await screen.findByTestId("screen")).toHaveProperty("textContent", "Priya");
    expect(replace).not.toHaveBeenCalled();
  });

  it("goes to the plain PIN pad when the session is cleared on this screen (Sign out, Lock)", async () => {
    saveStoredPosSession({ ...PRIYA, token: LIVE });
    renderGuarded();
    await screen.findByTestId("screen");
    act(() => saveStoredPosSession(null));
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/pos/login"));
    expect(screen.queryByTestId("screen")).toBeNull();
  });
});

describe("app build: PIN sign-in", () => {
  beforeEach(() => onPage("/pos/login/"));

  function renderPinPad() {
    return render(
      <PosSessionProvider initial={null}>
        <PinPad nextPath="/pos" />
      </PosSessionProvider>,
    );
  }

  async function typePin(digits: string) {
    for (const digit of digits) await userEvent.click(screen.getByTestId(`pos-pin-digit-${digit}`));
  }

  it("signs in at the API with the till's tenant and stores the session the API returns", async () => {
    window.localStorage.setItem("pos:terminal-binding", JSON.stringify({ tenantId: "tenant-9", deviceId: "dev-1" }));
    const fetchMock = stubFetch(() => jsonResponse(200, { status: "authenticated", token: LIVE, ...PRIYA }));
    renderPinPad();
    await screen.findByTestId("pos-terminal-binding");

    await typePin("1234");

    await waitFor(() => expect(replace).toHaveBeenCalledWith("/pos"));
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`${API}/pos/v1/auth/login`);
    expect(JSON.parse(init?.body as string)).toEqual({ pin: "1234", tenantId: "tenant-9", deviceId: "dev-1" });
    expect(JSON.parse(window.localStorage.getItem("pos:session") ?? "null")).toEqual({ ...PRIYA, token: LIVE });
  });

  it("finishes a multi-outlet sign-in at the API's select-outlet", async () => {
    window.localStorage.setItem("pos:terminal-binding", JSON.stringify({ tenantId: "tenant-9", deviceId: "dev-1" }));
    const answers = [
      jsonResponse(200, { status: "select_outlet", pendingToken: "pending-1", staff: PRIYA.staff, outlets: [PRIYA.outlet, { id: "o2", name: "Airport" }] }),
      jsonResponse(200, { status: "authenticated", token: LIVE, ...PRIYA }),
    ];
    const fetchMock = stubFetch(() => answers.shift() ?? jsonResponse(500, {}));
    renderPinPad();
    await screen.findByTestId("pos-terminal-binding");

    await typePin("1234");
    await userEvent.click(await screen.findByTestId("pos-outlet-o1"));

    await waitFor(() => expect(replace).toHaveBeenCalledWith("/pos"));
    expect(fetchMock.mock.calls[1][0]).toBe(`${API}/pos/v1/auth/select-outlet`);
    expect(JSON.parse(fetchMock.mock.calls[1][1]?.body as string)).toEqual({ pendingToken: "pending-1", outletId: "o1" });
    expect(JSON.parse(window.localStorage.getItem("pos:session") ?? "null")).toEqual({ ...PRIYA, token: LIVE });
  });

  it("stores nothing for a wrong PIN", async () => {
    window.localStorage.setItem("pos:terminal-binding", JSON.stringify({ tenantId: "tenant-9", deviceId: "dev-1" }));
    stubFetch(() => jsonResponse(401, { code: "invalid_pin", message: "Incorrect tenant or PIN" }));
    renderPinPad();
    await screen.findByTestId("pos-terminal-binding");

    await typePin("9999");

    expect((await screen.findByTestId("pos-pin-error")).textContent).toBe("Wrong PIN. Try again.");
    expect(window.localStorage.getItem("pos:session")).toBeNull();
    expect(replace).not.toHaveBeenCalled();
  });

  it("a till that was never set up says so, offers the way to set it up, and asks the API nothing", async () => {
    const fetchMock = stubFetch();
    renderPinPad();
    expect((await screen.findByTestId("pos-setup-device")).getAttribute("href")).toBe("/device");

    await typePin("1234");

    expect((await screen.findByTestId("pos-pin-error")).textContent).toBe(TILL_NOT_LINKED_MESSAGE);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(replace).not.toHaveBeenCalled();
  });
});

describe("app build: device enrolment and the start page", () => {
  const KDS_DEVICE: DeviceView = { id: "d1", tenantId: "t1", outletId: "o1", label: "Pass", type: "kds", role: "display", status: "active", enrolledAt: "2026-09-02T10:00:00.000Z", revokedAt: null };

  it("enrols at the API itself, with no token", async () => {
    onPage("/device/");
    const fetchMock = stubFetch(() => jsonResponse(201, { device: KDS_DEVICE, tenantName: "Spice Route", outletName: "Indiranagar" }));
    render(<DeviceScreen />);
    await userEvent.type(await screen.findByTestId("device-code-input"), "abc234");
    await userEvent.click(screen.getByTestId("device-enrol-submit"));

    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`${API}/device/v1/enroll`);
    expect(init?.headers).toEqual({ "content-type": "application/json" });
  });

  it("starts at enrolment until the till is set up, then at the POS - or the KDS for a kitchen display", () => {
    expect(appStartPath()).toBe("/device");
    window.localStorage.setItem("pos:terminal-binding", JSON.stringify({ tenantId: "t1", deviceId: "d1" }));
    expect(appStartPath()).toBe("/pos");
    writeStoredDevice(KDS_DEVICE);
    expect(appStartPath()).toBe("/kds");
  });
});
