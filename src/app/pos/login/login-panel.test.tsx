import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LoginPanel } from "./login-panel";

let query = "";
vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams(query) }));
const pinPad = vi.fn<(props: { nextPath: string }) => null>(() => null);
vi.mock("./pin-pad", () => ({ PinPad: (props: { nextPath: string }) => pinPad(props) }));

function renderPanel(search: string) {
  query = search;
  render(<LoginPanel />);
}

afterEach(() => {
  cleanup();
  pinPad.mockClear();
});

// restiq-web#389: a device the owner removed is told so, with the way to set it up again.
// restiq-web#608: the notices and the way back are read from the address in the browser (they were server searchParams).
describe("LoginPanel notices", () => {
  it("shows the removed notice with a link to set the device up again", () => {
    renderPanel("removed=1");
    const banner = screen.getByTestId("pos-login-removed-banner");
    expect(banner.getAttribute("role")).toBe("alert");
    expect(banner.textContent).toContain("This device was removed by the owner.");
    expect(screen.getByTestId("pos-login-removed-setup").getAttribute("href")).toBe("/device");
    expect(screen.queryByTestId("pos-login-expired-banner")).toBeNull();
  });

  it("prefers the removed notice when both are present", () => {
    renderPanel("removed=1&expired=1");
    expect(screen.getByTestId("pos-login-removed-banner")).toBeTruthy();
    expect(screen.queryByTestId("pos-login-expired-banner")).toBeNull();
  });

  it("shows the expired notice alone for expired=1", () => {
    renderPanel("expired=1");
    expect(screen.getByTestId("pos-login-expired-banner")).toBeTruthy();
    expect(screen.queryByTestId("pos-login-removed-banner")).toBeNull();
  });

  it("hands the PIN pad the page to return to, and only one inside the POS surface", () => {
    renderPanel(`next=${encodeURIComponent("/pos/orders/settle?orderId=o1")}`);
    expect(pinPad).toHaveBeenLastCalledWith({ nextPath: "/pos/orders/settle?orderId=o1" });
    cleanup();
    renderPanel(`next=${encodeURIComponent("https://evil.example/pos")}`);
    expect(pinPad).toHaveBeenLastCalledWith({ nextPath: "/pos" });
  });
});
