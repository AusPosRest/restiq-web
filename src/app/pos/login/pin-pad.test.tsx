import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderToString } from "react-dom/server";
import { PinPad } from "./pin-pad";

const replace = vi.fn();
let search = "";
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace }),
  useSearchParams: () => new URLSearchParams(search),
}));

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

async function typePin(digits: string) {
  for (const digit of digits) {
    await userEvent.click(screen.getByTestId(`pos-pin-digit-${digit}`));
  }
}

describe("PinPad", () => {
  beforeEach(() => {
    replace.mockReset();
    search = "";
    window.localStorage.clear();
    window.sessionStorage.clear();
    vi.unstubAllGlobals();
  });
  afterEach(cleanup);

  it("renders the keypad and four empty PIN dots", () => {
    render(<PinPad nextPath="/pos" />);
    expect(screen.getByTestId("pos-pin-pad")).toBeTruthy();
    for (let i = 0; i < 4; i++) {
      expect(screen.getByTestId(`pos-pin-dot-${i}`).className).not.toContain("bg-primary");
    }
    for (const digit of "0123456789") {
      expect(screen.getByTestId(`pos-pin-digit-${digit}`)).toBeTruthy();
    }
    expect(screen.getByTestId("pos-pin-backspace")).toBeTruthy();
    expect(screen.queryByTestId("pos-terminal-binding")).toBeNull();
  });

  it("says signing in clocks you in, as plain text not a fake button (restiq-web#551)", () => {
    render(<PinPad nextPath="/pos" />);
    expect(screen.getByText("Signing in clocks you in.")).toBeTruthy();
    expect(screen.queryByText("Clock In / Out")).toBeNull();
  });

  it("saves ?device=&tenant= as a terminal binding, shows it, and posts tenantId with the PIN", async () => {
    search = "device=dev-1&tenant=tenant-9";
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse(200, { status: "authenticated", staff: { id: "s1", name: "Priya" }, outlet: { id: "o1", name: "Spice Route" } }),
    );
    vi.stubGlobal("fetch", fetchMock);
    render(<PinPad nextPath="/pos" />);

    expect(await screen.findByTestId("pos-terminal-binding")).toHaveProperty("textContent", "This till is linked to a restaurant");
    expect(JSON.parse(window.localStorage.getItem("pos:terminal-binding") ?? "null")).toEqual({ tenantId: "tenant-9", deviceId: "dev-1" });

    await typePin("1234");

    await waitFor(() => expect(replace).toHaveBeenCalledWith("/pos"));
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    // #290: the enrolled device rides along so the API gives this till its own wrong-PIN allowance.
    expect(JSON.parse(init.body as string)).toEqual({ pin: "1234", tenantId: "tenant-9", deviceId: "dev-1" });
  });

  it("proves the till with the secret it got at enrolment (restiq-backend#209)", async () => {
    search = "device=dev-1&tenant=tenant-9";
    window.localStorage.setItem("device:secret:dev-1", "dvs_abc");
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse(200, { status: "authenticated", staff: { id: "s1", name: "Priya" }, outlet: { id: "o1", name: "Spice Route" } }),
    );
    vi.stubGlobal("fetch", fetchMock);
    render(<PinPad nextPath="/pos" />);
    await typePin("1234");
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/pos"));
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(JSON.parse(init.body as string)).toEqual({ pin: "1234", tenantId: "tenant-9", deviceId: "dev-1", deviceSecret: "dvs_abc" });
  });

  it("tells staff plainly when the till was removed (restiq-backend#209)", async () => {
    search = "device=dev-1&tenant=tenant-9";
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(jsonResponse(403, { error: { code: "device_revoked", message: "This device was removed by the owner - set it up again with a new code" } })),
    );
    render(<PinPad nextPath="/pos" />);
    await typePin("1234");
    expect(await screen.findByText("This device was removed by the owner - set it up again with a new code")).toBeTruthy();
    expect(replace).not.toHaveBeenCalled();
  });

  it("calls itself a kitchen display, not a till, when signing a KDS in (PE-21)", async () => {
    window.localStorage.setItem("pos:terminal-binding", JSON.stringify({ tenantId: "tenant-5", deviceId: "dev-5", tenantName: "Spice Route" }));
    vi.stubGlobal("fetch", vi.fn());
    render(<PinPad nextPath="/kds" />);
    expect(await screen.findByTestId("pos-terminal-binding")).toHaveProperty("textContent", "This kitchen display belongs to Spice Route");
  });

  it("reuses a previously saved binding with no query string, and clears it on Re-enrol", async () => {
    window.localStorage.setItem("pos:terminal-binding", JSON.stringify({ tenantId: "tenant-5", deviceId: "dev-5" }));
    vi.stubGlobal("fetch", vi.fn());
    render(<PinPad nextPath="/pos" />);

    expect(await screen.findByTestId("pos-terminal-binding")).toHaveProperty("textContent", "This till is linked to a restaurant");

    // restiq-web#473: the first tap only asks; Cancel keeps the till linked.
    await userEvent.click(screen.getByTestId("pos-rebind"));
    expect(window.localStorage.getItem("pos:terminal-binding")).not.toBeNull();
    await userEvent.click(screen.getByTestId("pin-pad-reenrol-cancel"));
    expect(screen.queryByTestId("pin-pad-reenrol-confirm")).toBeNull();
    expect(window.localStorage.getItem("pos:terminal-binding")).not.toBeNull();

    await userEvent.click(screen.getByTestId("pos-rebind"));
    await userEvent.click(screen.getByTestId("pin-pad-reenrol-confirm"));

    expect(screen.queryByTestId("pos-terminal-binding")).toBeNull();
    expect(window.localStorage.getItem("pos:terminal-binding")).toBeNull();
  });

  it("renders the same HTML as the server on first paint, even with a saved binding - no hydration error #418 (SE-21)", () => {
    window.localStorage.setItem("pos:terminal-binding", JSON.stringify({ tenantId: "tenant-5", deviceId: "dev-5" }));
    const html = renderToString(<PinPad nextPath="/pos" />);
    expect(html).not.toContain("pos-terminal-binding");
  });

  it("auto-submits at 4 digits and redirects on a correct PIN", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse(200, { status: "authenticated", staff: { id: "s1", name: "Priya" }, outlet: { id: "o1", name: "Spice Route" } }),
    );
    vi.stubGlobal("fetch", fetchMock);
    render(<PinPad nextPath="/pos" />);

    await typePin("1234");

    await waitFor(() => expect(replace).toHaveBeenCalledWith("/pos"));
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/pos/auth/login");
    expect(JSON.parse(init.body as string)).toEqual({ pin: "1234" });
  });

  it("shows an inline error on a wrong PIN and clears the dots", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse(401, { code: "invalid_pin", message: "Incorrect tenant or PIN" })));
    render(<PinPad nextPath="/pos" />);

    await typePin("9999");

    const error = await screen.findByTestId("pos-pin-error");
    expect(error.textContent).toBe("Wrong PIN. Try again.");
    expect(screen.getByTestId("pos-pin-dot-0").className).not.toContain("bg-primary");
    expect(replace).not.toHaveBeenCalled();
  });

  it("shows the outlet picker only when the backend requires outlet selection, then resubmits to select-outlet with the pendingToken", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse(200, {
          status: "select_outlet",
          pendingToken: "pending-jwt",
          staff: { id: "s1", name: "Priya" },
          outlets: [
            { id: "o1", name: "Spice Route - Indiranagar" },
            { id: "o2", name: "Spice Route - Koramangala" },
          ],
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse(200, { status: "authenticated", staff: { id: "s1", name: "Priya" }, outlet: { id: "o2", name: "Spice Route - Koramangala" } }),
      );
    vi.stubGlobal("fetch", fetchMock);
    render(<PinPad nextPath="/pos" />);

    expect(screen.queryByTestId("pos-outlet-picker")).toBeNull();

    await typePin("1234");

    const picker = await screen.findByTestId("pos-outlet-picker");
    expect(picker).toBeTruthy();
    expect(screen.getByTestId("pos-outlet-o1")).toBeTruthy();
    expect(screen.getByTestId("pos-outlet-o2")).toBeTruthy();

    await userEvent.click(screen.getByTestId("pos-outlet-o2"));

    await waitFor(() => expect(replace).toHaveBeenCalledWith("/pos"));
    const [url, secondInit] = fetchMock.mock.calls[1] as [string, RequestInit];
    expect(url).toBe("/pos/auth/select-outlet");
    expect(JSON.parse(secondInit.body as string)).toEqual({ pendingToken: "pending-jwt", outletId: "o2" });
  });

  it("signs a till straight into its own outlet, with the restaurant's name, when it was enrolled to one", async () => {
    search = "device=dev-1&tenant=tenant-9&outlet=o2&name=Binflow+Foods";
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse(200, {
          status: "select_outlet",
          pendingToken: "pending-jwt",
          staff: { id: "s1", name: "Priya" },
          outlets: [
            { id: "o1", name: "Binflow Indiranagar" },
            { id: "o2", name: "Binflow Koramangala" },
          ],
        }),
      )
      .mockResolvedValueOnce(jsonResponse(200, { status: "authenticated", staff: { id: "s1", name: "Priya" }, outlet: { id: "o2", name: "Binflow Koramangala" } }));
    vi.stubGlobal("fetch", fetchMock);
    render(<PinPad nextPath="/pos" />);

    expect((await screen.findByTestId("pos-terminal-binding")).textContent).toBe("This till belongs to Binflow Foods");
    await typePin("1234");

    await waitFor(() => expect(replace).toHaveBeenCalledWith("/pos"));
    expect(screen.queryByTestId("pos-outlet-picker")).toBeNull();
    expect(JSON.parse((fetchMock.mock.calls[1] as [string, RequestInit])[1].body as string)).toEqual({ pendingToken: "pending-jwt", outletId: "o2" });
  });

  it("shows a live lockout countdown after 5 wrong attempts and re-enables the keypad once it expires", async () => {
    // The real backend's 429 carries no lockedUntil (see pin-pad.tsx's file
    // header) - the countdown is timed off this tab's own clock the moment
    // the response arrives, so mocking Date.now around a fixed window keeps
    // this deterministic without waiting out a real 30s.
    const nowSpy = vi.spyOn(Date, "now");
    const start = Date.now();
    nowSpy.mockImplementation(() => start);
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse(429, { code: "locked_out", message: "Too many attempts" })));
    render(<PinPad nextPath="/pos" />);

    await typePin("0000");

    expect(await screen.findByTestId("pos-pin-locked")).toBeTruthy();
    expect(screen.getByTestId("pos-pin-lockout-countdown").textContent).toBe("30s");

    nowSpy.mockImplementation(() => start + 31_000);
    await waitFor(() => expect(screen.queryByTestId("pos-pin-locked")).toBeNull(), { timeout: 2000 });
    expect(screen.getByTestId("pos-pin-pad")).toBeTruthy();
    expect(screen.getByTestId("pos-pin-digit-1")).toBeTruthy();
    nowSpy.mockRestore();
  });
});
