import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import DeleteAccountPage, { metadata } from "./page";

afterEach(cleanup);

describe("Delete account page (issue #604)", () => {
  it("has the title and one h1", () => {
    render(<DeleteAccountPage />);
    expect(metadata.title).toBe("Delete your account · NiftyPOS");
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Delete your NiftyPOS account");
  });

  it("links to the contact email, privacy policy and home, and states 30 days", () => {
    const { container } = render(<DeleteAccountPage />);
    expect(screen.getByTestId("delete-account-email").getAttribute("href")).toBe("mailto:info@niftypos.com.au");
    expect(screen.getByTestId("delete-account-privacy").getAttribute("href")).toBe("/privacy");
    expect(screen.getByTestId("delete-account-home").getAttribute("href")).toBe("/");
    expect(container.textContent).toContain("30 days");
  });
});
