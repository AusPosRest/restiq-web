// Issue #561: the reason field only shows when the reason is kept; when it is
// required, a hint says why the button is greyed out.
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ConfirmReasonDialog } from "./confirm-reason-dialog";

describe("ConfirmReasonDialog (admin)", () => {
  afterEach(cleanup);

  it("without a required reason shows no field and confirms at once", async () => {
    const onConfirm = vi.fn();
    render(
      <ConfirmReasonDialog open reasonRequired={false} title="Delete this table?" description="D" verb="Delete table" onCancel={vi.fn()} onConfirm={onConfirm} />,
    );
    expect(screen.queryByTestId("confirm-reason")).toBeNull();
    expect(screen.queryByTestId("confirm-reason-hint")).toBeNull();
    const submit = screen.getByTestId("confirm-submit") as HTMLButtonElement;
    expect(submit.disabled).toBe(false);
    await userEvent.click(submit);
    expect(onConfirm).toHaveBeenCalledWith("");
  });

  it("with a required reason shows the hint and stays disabled until text is typed", async () => {
    const onConfirm = vi.fn();
    render(
      <ConfirmReasonDialog open title="Change this role?" description="D" verb="Change role" placeholder="e.g. Promoted to manager" onCancel={vi.fn()} onConfirm={onConfirm} />,
    );
    const field = screen.getByTestId("confirm-reason");
    expect(field.getAttribute("placeholder")).toBe("e.g. Promoted to manager");
    expect(screen.getByTestId("confirm-reason-hint").textContent).toBe("Type a reason to continue");
    const submit = screen.getByTestId("confirm-submit") as HTMLButtonElement;
    expect(submit.disabled).toBe(true);

    await userEvent.type(field, "Runs the floor now");
    expect(submit.disabled).toBe(false);
    expect(screen.queryByTestId("confirm-reason-hint")).toBeNull();
    await userEvent.click(submit);
    expect(onConfirm).toHaveBeenCalledWith("Runs the floor now");
  });

  it("keeps the price-change placeholder by default", () => {
    render(<ConfirmReasonDialog open title="T" description="D" verb="Save" onCancel={vi.fn()} onConfirm={vi.fn()} />);
    expect(screen.getByTestId("confirm-reason").getAttribute("placeholder")).toBe("e.g. Supplier cost increase");
  });
});
