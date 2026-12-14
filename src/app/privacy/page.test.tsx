import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import PrivacyPage, { metadata } from "./page";

afterEach(cleanup);

describe("Privacy policy page (issue #435)", () => {
  it("has the title, one h1 and section headings", () => {
    render(<PrivacyPage />);
    expect(metadata.title).toBe("Privacy policy · NiftyPOS");
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(screen.getAllByRole("heading", { level: 2 }).length).toBeGreaterThanOrEqual(8);
    expect(screen.getByTestId("privacy-updated").textContent).toBe("Last updated: 14 December 2026");
  });

  it("names the business and the contact email", () => {
    const { container } = render(<PrivacyPage />);
    for (const token of ["NiftyPOS", "info@niftypos.com.au"]) {
      expect(container.textContent).toContain(token);
    }
  });
});
