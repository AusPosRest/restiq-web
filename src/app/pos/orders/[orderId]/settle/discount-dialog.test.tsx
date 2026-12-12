import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { DiscountDialog } from "./discount-dialog";

afterEach(cleanup);

describe("DiscountDialog - Remove discount (restiq-web#544)", () => {
  it("shows Remove discount when a discount is already on the bill, and calls back then closes", async () => {
    const onRemove = vi.fn();
    const onCancel = vi.fn();
    render(<DiscountDialog open subtotalMinor={78000} currency="INR" onCancel={onCancel} onApply={vi.fn()} onRemove={onRemove} />);

    await userEvent.click(screen.getByTestId("discount-remove"));
    expect(onRemove).toHaveBeenCalledTimes(1);
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it("has no Remove discount when there is no discount yet", () => {
    render(<DiscountDialog open subtotalMinor={78000} currency="INR" onCancel={vi.fn()} onApply={vi.fn()} />);
    expect(screen.getByTestId("discount-dialog")).toBeTruthy();
    expect(screen.queryByTestId("discount-remove")).toBeNull();
  });
});
