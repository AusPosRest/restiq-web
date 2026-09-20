// Header sound toggle (issue #281): off by default, remembered per browser.
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { KdsHeader } from "./kds-header";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn() }),
}));

describe("KdsHeader sound toggle", () => {
  afterEach(() => {
    cleanup();
    localStorage.clear();
  });

  it("starts off, turns on with a tap and remembers the choice", () => {
    render(<KdsHeader activeMode="expo" />);
    const toggle = screen.getByTestId("kds-sound-toggle");
    expect(toggle.getAttribute("aria-pressed")).toBe("false");

    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-pressed")).toBe("true");
    expect(localStorage.getItem("kds:sound")).toBe("on");

    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-pressed")).toBe("false");
    expect(localStorage.getItem("kds:sound")).toBe("off");
  });
});
