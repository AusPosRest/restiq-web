// Generate code drawer: each label names its select for screen readers (#553).
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "../toast";
import { GenerateCodeDialog } from "./generate-code-dialog";

describe("GenerateCodeDialog", () => {
  afterEach(cleanup);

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
});
