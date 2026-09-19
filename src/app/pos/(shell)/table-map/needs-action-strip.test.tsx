import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { NeedsActionStrip } from "./needs-action-strip";
import type { AttentionItem } from "./live-floor-state";

afterEach(cleanup);

function item(overrides: Partial<AttentionItem> = {}): AttentionItem {
  return { kind: "ready", tableId: "t1", orderId: "order-1", text: "T1 food ready", actionLabel: "Serve", ...overrides };
}

describe("NeedsActionStrip", () => {
  it("renders nothing when there are no items", () => {
    const { container } = render(<NeedsActionStrip items={[]} onSelect={vi.fn()} />);
    expect(container.innerHTML).toBe("");
  });

  it("renders a labeled region with one button per item, text always visible", () => {
    render(<NeedsActionStrip items={[item(), item({ kind: "unclaimed", tableId: "t2", text: "T2 QR order" })]} onSelect={vi.fn()} />);
    expect(screen.getByTestId("needs-action-strip").getAttribute("aria-label")).toBe("Needs action");
    expect(screen.getByTestId("needs-action-t1").textContent).toContain("T1 food ready");
    expect(screen.getByTestId("needs-action-t2").textContent).toContain("T2 QR order");
  });

  it("calls onSelect with the tapped item", async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    const readyItem = item();
    render(<NeedsActionStrip items={[readyItem]} onSelect={onSelect} />);

    await user.click(screen.getByTestId("needs-action-t1"));

    expect(onSelect).toHaveBeenCalledWith(readyItem);
  });
});
