// #549: sign-out sits in the tab row, so one stray tap must not sign the display out.
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const replace = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace }) }));

import { KdsHeader } from "./kds-header";

describe("KdsHeader sign-out", () => {
  afterEach(() => {
    cleanup();
    replace.mockReset();
    vi.unstubAllGlobals();
  });

  it("asks first, and Cancel keeps the display signed in", () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetchMock);
    render(<KdsHeader activeMode="station" />);

    fireEvent.click(screen.getByTestId("kds-sign-out"));
    expect(screen.getByText("Sign this display out?")).toBeTruthy();
    fireEvent.click(screen.getByTestId("kds-sign-out-cancel"));

    expect(screen.queryByTestId("kds-sign-out-dialog")).toBeNull();
    expect(fetchMock).not.toHaveBeenCalledWith("/pos/auth/logout", expect.anything());
    expect(replace).not.toHaveBeenCalled();
  });

  it("signs out only on Sign out", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetchMock);
    render(<KdsHeader activeMode="bumped" />);

    fireEvent.click(screen.getByTestId("kds-sign-out"));
    expect(fetchMock).not.toHaveBeenCalledWith("/pos/auth/logout", expect.anything());
    fireEvent.click(screen.getByTestId("kds-sign-out-confirm"));

    await vi.waitFor(() => expect(replace).toHaveBeenCalledWith("/pos/login"));
    expect(fetchMock).toHaveBeenCalledWith("/pos/auth/logout", { method: "POST" });
  });

  it("keeps the kitchen screen's dark theme on the question", () => {
    render(
      <div className="kds-theme" data-testid="theme-root">
        <KdsHeader activeMode="station" />
      </div>,
    );
    fireEvent.click(screen.getByTestId("kds-sign-out"));
    expect(screen.getByTestId("theme-root").contains(screen.getByTestId("kds-sign-out-dialog"))).toBe(true);
  });
});
