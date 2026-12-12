// Issue #214: the kiosk chrome only exists on an enrolled kiosk tab, resets
// the session after IDLE_MS of no activity, and "Start over" does it at once
// on an empty cart. Issue #555: a countdown warns first, Start over asks first.
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HEARTBEAT_MS } from "../pos/device-heartbeat";
import { IDLE_MS, KioskChrome, KioskFrame, WARN_MS } from "./kiosk-chrome";

const replace = vi.fn();
let pathname = "/qr/menu";
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace, push: vi.fn() }),
  usePathname: () => pathname,
}));

const KIOSK = { id: "dev-1", tenantId: "t", outletId: "out-1", label: "K", type: "kiosk", role: "terminal", status: "active", enrolledAt: "", revokedAt: null };
const HOME = "/qr/kiosk/out-1?device=dev-1";

beforeEach(() => {
  replace.mockReset();
  pathname = "/qr/menu";
  sessionStorage.clear();
  localStorage.clear();
  vi.stubGlobal("fetch", vi.fn(() => Promise.resolve(new Response("{}", { status: 200 }))));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("KioskChrome", () => {
  it("renders nothing on a tab that is not a kiosk", () => {
    render(<KioskChrome />);
    expect(screen.queryByTestId("kiosk-chrome")).toBeNull();
  });

  it("renders nothing on the attract screen even for a kiosk tab", async () => {
    sessionStorage.setItem("device:enrolled", JSON.stringify(KIOSK));
    pathname = "/qr/kiosk/out-1";
    render(<KioskChrome />);
    await act(async () => undefined);
    expect(screen.queryByTestId("kiosk-chrome")).toBeNull();
  });

  function stubCart(count: number) {
    const cart = { sessionId: "s1", totalMinor: 500 * count, currency: "INR", guests: count ? [{ guestId: "g1", guestName: "A", subtotalMinor: 500 * count, lines: [{ quantity: count }] }] : [] };
    vi.stubGlobal("fetch", vi.fn((url: string) => Promise.resolve(new Response(url === "/qr/api/cart" ? JSON.stringify(cart) : "{}", { status: 200 }))));
  }
  const ended = () => vi.mocked(fetch).mock.calls.some((call) => call[0] === "/qr/auth/kiosk/end");

  it("Start over with an empty cart ends the session and returns to the attract screen at once", async () => {
    stubCart(0);
    sessionStorage.setItem("device:enrolled", JSON.stringify(KIOSK));
    render(<KioskChrome />);
    const button = await screen.findByTestId("kiosk-start-over");
    await act(async () => {
      button.click();
    });
    await act(async () => undefined);
    expect(screen.queryByTestId("kiosk-start-over-confirm")).toBeNull();
    expect(ended()).toBe(true);
    expect(replace).toHaveBeenCalledWith(HOME);
  });

  it("Start over with items in the cart asks first; Keep my order keeps it (#555)", async () => {
    stubCart(2);
    sessionStorage.setItem("device:enrolled", JSON.stringify(KIOSK));
    render(<KioskChrome />);
    await act(async () => {
      (await screen.findByTestId("kiosk-start-over")).click();
    });
    expect(screen.getByTestId("kiosk-start-over-confirm").textContent).toContain("This clears the order.");
    expect(ended()).toBe(false);

    await act(async () => {
      screen.getByTestId("kiosk-start-over-cancel").click();
    });
    expect(screen.queryByTestId("kiosk-start-over-confirm")).toBeNull();
    expect(replace).not.toHaveBeenCalled();

    await act(async () => {
      screen.getByTestId("kiosk-start-over").click();
    });
    await act(async () => {
      screen.getByTestId("kiosk-start-over-confirm-yes").click();
    });
    await act(async () => undefined);
    expect(ended()).toBe(true);
    expect(replace).toHaveBeenCalledWith(HOME);
  });

  it("resets after the idle timeout, but activity pushes the timeout back", async () => {
    vi.useFakeTimers();
    sessionStorage.setItem("device:enrolled", JSON.stringify(KIOSK));
    render(<KioskChrome />);
    await act(async () => undefined);
    expect(screen.getByTestId("kiosk-chrome")).toBeTruthy();

    await act(async () => {
      vi.advanceTimersByTime(IDLE_MS - 1_000);
    });
    await act(async () => {
      window.dispatchEvent(new Event("pointerdown"));
    });
    await act(async () => {
      vi.advanceTimersByTime(IDLE_MS - 1_000);
    });
    expect(replace).not.toHaveBeenCalled();

    await act(async () => {
      vi.advanceTimersByTime(2_000);
    });
    await act(async () => undefined);
    expect(replace).toHaveBeenCalledWith(HOME);
  });

  it("warns 15 s before the reset; Keep ordering cancels it and restarts the idle time (#555)", async () => {
    vi.useFakeTimers();
    sessionStorage.setItem("device:enrolled", JSON.stringify(KIOSK));
    render(<KioskChrome />);
    await act(async () => undefined);

    expect(WARN_MS).toBe(15_000);
    await act(async () => {
      vi.advanceTimersByTime(75_000 - 1);
    });
    expect(screen.queryByTestId("kiosk-idle-warning")).toBeNull();
    await act(async () => {
      vi.advanceTimersByTime(1);
    });
    expect(screen.getByTestId("kiosk-idle-warning").textContent).toContain("Still ordering?");
    expect(screen.getByTestId("kiosk-idle-seconds").textContent).toContain("15 seconds");
    await act(async () => {
      vi.advanceTimersByTime(5_000);
    });
    expect(screen.getByTestId("kiosk-idle-seconds").textContent).toContain("10 seconds");

    await act(async () => {
      screen.getByTestId("kiosk-idle-continue").click();
    });
    expect(screen.queryByTestId("kiosk-idle-warning")).toBeNull();
    // The full idle time starts again: no reset at the old 90 s mark.
    await act(async () => {
      vi.advanceTimersByTime(IDLE_MS - 1_000);
    });
    await act(async () => undefined);
    expect(replace).not.toHaveBeenCalled();
    expect(screen.getByTestId("kiosk-idle-warning")).toBeTruthy();
  });

  it("with no touch the warning shows at 75 s and the kiosk resets at 90 s (#555)", async () => {
    vi.useFakeTimers();
    sessionStorage.setItem("device:enrolled", JSON.stringify(KIOSK));
    render(<KioskChrome />);
    await act(async () => undefined);
    await act(async () => {
      vi.advanceTimersByTime(IDLE_MS - WARN_MS);
    });
    expect(screen.getByTestId("kiosk-idle-warning")).toBeTruthy();
    await act(async () => {
      vi.advanceTimersByTime(WARN_MS - 1_000);
    });
    expect(replace).not.toHaveBeenCalled();
    await act(async () => {
      vi.advanceTimersByTime(1_000);
    });
    await act(async () => undefined);
    expect(replace).toHaveBeenCalledWith(HOME);
  });

  it("sends a kiosk tab that lands on bare /qr back to its attract screen", async () => {
    sessionStorage.setItem("device:enrolled", JSON.stringify(KIOSK));
    pathname = "/qr";
    render(<KioskChrome />);
    await act(async () => undefined);
    expect(replace).toHaveBeenCalledWith(HOME);
  });

  it("KioskFrame draws the kiosk body, screen and hardware around the page on a kiosk tab", async () => {
    sessionStorage.setItem("device:enrolled", JSON.stringify(KIOSK));
    render(<KioskFrame><p data-testid="page">menu</p></KioskFrame>);
    await act(async () => undefined);
    const screenEl = screen.getByTestId("kiosk-screen");
    expect(screen.getByTestId("kiosk-device")).toBeTruthy();
    expect(screen.getByTestId("kiosk-hardware")).toBeTruthy();
    // The page renders inside the screen, under the kiosk bar.
    expect(screenEl.contains(screen.getByTestId("page"))).toBe(true);
    expect(screenEl.contains(screen.getByTestId("kiosk-chrome"))).toBe(true);
  });

  it("KioskFrame draws the kiosk on the attract screen even before the tab is enrolled", () => {
    // A fresh tab opened from the console's "Open kiosk" link.
    pathname = "/qr/kiosk/out-1";
    render(<KioskFrame><p data-testid="page">tap to start</p></KioskFrame>);
    expect(screen.getByTestId("kiosk-screen").contains(screen.getByTestId("page"))).toBe(true);
  });

  it("KioskFrame leaves a normal guest tab untouched", () => {
    render(<KioskFrame><p data-testid="page">menu</p></KioskFrame>);
    expect(screen.getByTestId("page")).toBeTruthy();
    expect(screen.queryByTestId("kiosk-device")).toBeNull();
    expect(screen.queryByTestId("kiosk-hardware")).toBeNull();
  });
});

// Issue #389: an ordering screen on a kiosk tab reports in with the stored
// device's ids; a normal guest never does, and a failed beat changes nothing.
describe("KioskChrome heartbeat", () => {
  const heartbeats = () => vi.mocked(fetch).mock.calls.filter((call) => call[0] === "/qr/auth/kiosk/heartbeat");

  it("beats with the stored kiosk's outlet and device on an ordering screen, then on the interval", async () => {
    vi.useFakeTimers();
    sessionStorage.setItem("device:enrolled", JSON.stringify(KIOSK));
    render(<KioskChrome />);
    await act(async () => undefined);
    expect(heartbeats()).toHaveLength(1);
    expect(JSON.parse(String((heartbeats()[0] as [string, RequestInit])[1].body))).toEqual({ outletId: "out-1", deviceId: "dev-1" });
    await act(async () => {
      vi.advanceTimersByTime(HEARTBEAT_MS);
    });
    expect(heartbeats()).toHaveLength(2);
  });

  it("ignores a 404 mid-order - the guest keeps the screen", async () => {
    sessionStorage.setItem("device:enrolled", JSON.stringify(KIOSK));
    vi.stubGlobal("fetch", vi.fn(() => Promise.resolve(new Response(JSON.stringify({ error: { code: "not_found", message: "No such outlet or kiosk" } }), { status: 404 }))));
    render(<KioskChrome />);
    await act(async () => undefined);
    expect(heartbeats()).toHaveLength(1);
    expect(screen.getByTestId("kiosk-chrome")).toBeTruthy();
    expect(replace).not.toHaveBeenCalled();
  });

  it("never beats for a normal QR guest", async () => {
    render(<KioskFrame><p>menu</p></KioskFrame>);
    await act(async () => undefined);
    expect(heartbeats()).toHaveLength(0);
  });

  it("does not beat from the chrome on the attract screen (KioskStart does)", async () => {
    sessionStorage.setItem("device:enrolled", JSON.stringify(KIOSK));
    pathname = "/qr/kiosk/out-1";
    render(<KioskChrome />);
    await act(async () => undefined);
    expect(heartbeats()).toHaveLength(0);
  });
});
