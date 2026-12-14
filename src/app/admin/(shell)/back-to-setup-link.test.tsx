import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { STEP_META } from "../checklist-state";
import { BackToSetupLink } from "./back-to-setup-link";

afterEach(cleanup);

describe("BackToSetupLink (#557)", () => {
  it("shows 'Back to setup' linking to the checklist when the page was opened from setup", () => {
    render(<BackToSetupLink from="setup" />);
    const link = screen.getByTestId("back-to-setup-link");
    expect(link.textContent).toContain("Back to setup");
    expect(link.getAttribute("href")).toBe("/admin/onboarding");
  });

  it("shows nothing without ?from=setup", () => {
    render(<BackToSetupLink />);
    expect(screen.queryByTestId("back-to-setup-link")).toBeNull();
  });

  it("every checklist step link carries ?from=setup", () => {
    for (const meta of Object.values(STEP_META)) expect(meta.href).toMatch(/\?from=setup$/);
  });
});
