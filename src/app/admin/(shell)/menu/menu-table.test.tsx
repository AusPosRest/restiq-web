import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { ToastProvider } from "../toast";
import { MenuTable } from "./menu-table";
import type { ItemView } from "./menu-state";

const ITEM: ItemView = {
  id: "item-1",
  categoryId: "cat-1",
  name: "Masala Dosa",
  shortName: "Dosa",
  available: true,
  priceMinor: 12000,
  currency: "INR",
  variants: [],
  modifierGroups: [],
  allergens: [],
};

afterEach(cleanup);

describe("MenuTable", () => {
  // #552: rows cannot be dragged yet, so no grip handle column promises they can.
  it("has no drag handle column", () => {
    render(
      <ToastProvider>
        <MenuTable items={[ITEM]} currency="INR" onSelect={() => {}} onAvailabilityChanged={() => {}} />
      </ToastProvider>,
    );
    expect(screen.getByTestId("menu-table").querySelectorAll("thead th")).toHaveLength(4);
    expect(screen.getByTestId("menu-item-row-item-1").querySelectorAll("td")).toHaveLength(4);
    expect(screen.getByTestId("menu-table").querySelector("svg.lucide-grip-vertical")).toBeNull();
  });
});
