import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PosNav } from "./pos-nav";

vi.mock("next/navigation", () => ({
  usePathname: () => "/pos/counter",
}));

describe("PosNav", () => {
  afterEach(cleanup);

  it("renders all five sections with correct hrefs, twice each (rail + tab bar)", () => {
    render(<PosNav />);

    const items: [string, string][] = [
      ["floor", "/pos/table-map"],
      ["counter", "/pos/counter"],
      ["orders", "/pos/open-orders"],
      ["shift", "/pos/shift"],
      ["status", "/pos/status"],
    ];
    for (const [key, href] of items) {
      const links = screen.getAllByTestId(`pos-nav-${key}`);
      expect(links).toHaveLength(2);
      for (const link of links) {
        expect(link).toHaveProperty("href", expect.stringContaining(href));
      }
    }
  });

  it("marks the item matching the current pathname as active", () => {
    render(<PosNav />);

    for (const link of screen.getAllByTestId("pos-nav-counter")) {
      expect(link.getAttribute("aria-current")).toBe("page");
    }
    for (const link of screen.getAllByTestId("pos-nav-floor")) {
      expect(link.getAttribute("aria-current")).toBeNull();
    }
  });
});
