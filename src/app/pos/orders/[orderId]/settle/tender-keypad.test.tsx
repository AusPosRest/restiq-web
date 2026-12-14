import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TenderKeypad } from "./tender-keypad";

// Null outside the app router, like the other suites; restiq-web#470 sets them for the shift link test.
let pathname: string | null = null;
let query = "";
vi.mock("next/navigation", () => ({ usePathname: () => pathname, useSearchParams: () => new URLSearchParams(query) }));

afterEach(() => {
  cleanup();
  pathname = null;
  query = "";
});

function keypad(currency: string, withTerminal = false) {
  render(
    <TenderKeypad
      currency={currency}
      remainingMinor={5000}
      tenders={[]}
      onAddTender={vi.fn()}
      onRemoveTender={vi.fn()}
      onSendToTerminal={withTerminal ? vi.fn() : undefined}
    />,
  );
}

describe("TenderKeypad payment methods", () => {
  it("offers Cash and External, never UPI, for an AUD till", () => {
    keypad("AUD");
    expect(screen.getByTestId("tender-method-cash")).toBeTruthy();
    expect(screen.getByTestId("tender-method-external")).toBeTruthy();
    expect(screen.queryByTestId("tender-method-upi_manual")).toBeNull();
  });

  it("adds Card for AUD when the outlet can send to a terminal", () => {
    keypad("AUD", true);
    expect(screen.getByTestId("tender-method-card_terminal")).toBeTruthy();
    expect(screen.queryByTestId("tender-method-upi_manual")).toBeNull();
  });

  it("still offers UPI for an INR till", () => {
    keypad("INR");
    expect(screen.getByTestId("tender-method-upi_manual")).toBeTruthy();
  });
});

describe("TenderKeypad - cash locked without a shift (restiq-web#470)", () => {
  it("sends the cashier to open a shift carrying the current screen as returnTo", () => {
    pathname = "/pos/orders/o1/settle";
    query = "x=1";
    render(<TenderKeypad currency="AUD" remainingMinor={5000} tenders={[]} cashLocked onAddTender={vi.fn()} onRemoveTender={vi.fn()} />);
    fireEvent.click(screen.getByTestId("tender-method-cash"));
    expect(screen.getByTestId("tender-open-shift").getAttribute("href")).toBe(`/pos/shift?returnTo=${encodeURIComponent("/pos/orders/o1/settle?x=1")}`);
  });
});

describe("TenderKeypad - nothing preselected (restiq-web#469)", () => {
  it("records nothing until a method is chosen, then the one exact-amount action records it", () => {
    const onAddTender = vi.fn();
    render(<TenderKeypad currency="AUD" remainingMinor={3750} tenders={[]} onAddTender={onAddTender} onRemoveTender={vi.fn()} />);
    expect(screen.queryByTestId("tender-fill-remaining")).toBeNull();
    expect(screen.queryByTestId("tender-add")).toBeNull();

    fireEvent.click(screen.getByTestId("tender-method-cash"));
    expect(screen.getByTestId("tender-fill-remaining").textContent).toBe("Take A$37.50 cash");
    fireEvent.click(screen.getByTestId("tender-fill-remaining"));
    expect(onAddTender).toHaveBeenCalledTimes(1);
    expect(onAddTender).toHaveBeenCalledWith("cash", 3750, undefined);
  });

  it("keeps the keypad behind Different amount", () => {
    render(<TenderKeypad currency="AUD" remainingMinor={3750} tenders={[]} onAddTender={vi.fn()} onRemoveTender={vi.fn()} />);
    fireEvent.click(screen.getByTestId("tender-method-cash"));
    expect(screen.queryByTestId("tender-keypad-amount-display")).toBeNull();
    const toggle = screen.getByTestId("tender-different-amount");
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByTestId("tender-keypad-amount-display")).toBeTruthy();
    expect(screen.getByTestId("tender-add")).toHaveProperty("disabled", true);
  });
});

describe("TenderKeypad - Different amount keys cents (restiq-web#542)", () => {
  function keyIn(keys: string[]) {
    const onAddTender = vi.fn();
    render(<TenderKeypad currency="AUD" remainingMinor={5000} tenders={[]} onAddTender={onAddTender} onRemoveTender={vi.fn()} />);
    fireEvent.click(screen.getByTestId("tender-method-cash"));
    fireEvent.click(screen.getByTestId("tender-different-amount"));
    for (const key of keys) fireEvent.click(screen.getByTestId(key === "." ? "tender-keypad-amount-decimal" : `tender-keypad-amount-digit-${key}`));
    fireEvent.click(screen.getByTestId("tender-add"));
    return onAddTender;
  }

  it("keys 18.75 as 1875 cents", () => {
    expect(keyIn(["1", "8", ".", "7", "5"])).toHaveBeenCalledWith("cash", 1875, undefined);
  });

  it("ignores a second point and a third decimal digit", () => {
    expect(keyIn(["1", "8", ".", "7", ".", "5", "9"])).toHaveBeenCalledWith("cash", 1875, undefined);
  });

  it("still reads 18 as 18.00", () => {
    expect(keyIn(["1", "8"])).toHaveBeenCalledWith("cash", 1800, undefined);
  });
});
