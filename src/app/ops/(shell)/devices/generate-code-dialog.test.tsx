// Generate code drawer: each label names its select for screen readers (#553).
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "../toast";
import { GenerateCodeDialog } from "./generate-code-dialog";

describe("GenerateCodeDialog", () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("links the Tenant, Outlet and Device Type labels to their selects", () => {
    render(
      <ToastProvider>
        <GenerateCodeDialog open onClose={vi.fn()} tenants={[{ id: "t1", name: "Spice Route" }]} />
      </ToastProvider>,
    );
    expect(screen.getByLabelText("Tenant")).toBe(screen.getByTestId("generate-code-tenant"));
    expect(screen.getByLabelText("Outlet")).toBe(screen.getByTestId("generate-code-outlet"));
    expect(screen.getByLabelText("Device Type")).toBe(screen.getByTestId("generate-code-type"));
  });

  it("shows a disabled Loading outlets... while a tenant's outlets load (#558)", async () => {
    vi.stubGlobal("fetch", vi.fn(() => new Promise<Response>(() => undefined)));
    const user = userEvent.setup();
    render(
      <ToastProvider>
        <GenerateCodeDialog open onClose={vi.fn()} tenants={[{ id: "t1", name: "Spice Route" }]} />
      </ToastProvider>,
    );
    await user.selectOptions(screen.getByTestId("generate-code-tenant"), "t1");
    const outlet = screen.getByTestId("generate-code-outlet") as HTMLSelectElement;
    expect(outlet.disabled).toBe(true);
    expect(outlet.options[0].textContent).toBe("Loading outlets...");
  });
});
