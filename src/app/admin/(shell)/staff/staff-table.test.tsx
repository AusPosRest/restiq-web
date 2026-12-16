import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { RoleView, StaffView } from "./staff-state";
import { StaffTable } from "./staff-table";

const ROLES: RoleView[] = [
  { id: "r-owner", name: "Owner", isSystem: true },
  { id: "r-manager", name: "Manager", isSystem: true },
  { id: "r-cashier", name: "Cashier", isSystem: true },
  { id: "r-waiter", name: "Waiter", isSystem: true },
  { id: "r-kitchen", name: "Kitchen", isSystem: true },
  { id: "r-accountant", name: "Accountant", isSystem: true },
];

const STAFF: StaffView[] = [
  { id: "s1", name: "Priya Nair", email: "priya@example.com", roleId: "r-cashier", roleName: "Cashier", pinStatus: "active" },
  { id: "s2", name: "Arjun Rao", email: "arjun@example.com", roleId: "r-waiter", roleName: "Waiter", pinStatus: "none" },
];

function noop() {}

afterEach(() => cleanup());

describe("StaffTable", () => {
  it("renders a row per staff member with name, email, role and PIN status", () => {
    render(<StaffTable staff={STAFF} roles={ROLES} busyStaffId={null} issuedPin={null} onRoleSelected={noop} onIssuePin={noop} onShowPin={noop} onRevokeRequested={noop} onDismissIssuedPin={noop} />);

    expect(screen.getByTestId("staff-row-s1").textContent).toContain("Priya Nair");
    expect(screen.getByTestId("staff-row-s1").textContent).toContain("priya@example.com");
    expect((screen.getByTestId("staff-role-select-s1") as HTMLSelectElement).value).toBe("r-cashier");
    expect(screen.getByTestId("staff-pin-status-s1").textContent).toBe("Active");
    expect(screen.getByTestId("staff-pin-status-s2").textContent).toBe("No PIN");
  });

  it("on a phone hides Email and moves the PIN status under the name so the actions fit (#572)", () => {
    const { rerender } = render(<StaffTable staff={STAFF} roles={ROLES} busyStaffId={null} issuedPin={null} onRoleSelected={noop} onIssuePin={noop} onShowPin={noop} onRevokeRequested={noop} onDismissIssuedPin={noop} />);
    const emailCell = Array.from(screen.getByTestId("staff-row-s1").querySelectorAll("td")).find((td) => td.textContent === "priya@example.com");
    expect(emailCell?.className).toContain("hidden");
    expect(emailCell?.className).toContain("sm:table-cell");
    expect(screen.getByTestId("staff-pin-status-s1").closest("td")?.className).toContain("hidden");
    expect(screen.getByTestId("staff-pin-status-phone-s1").textContent).toBe("Active");
    expect(screen.getByTestId("staff-pin-status-phone-s1").className).toContain("sm:hidden");
    expect(screen.queryByTestId("staff-scroll-hint")).toBeNull();

    // The Outlets column can still overflow a phone - then say the table scrolls.
    const outlets = [{ id: "o1", name: "MG Road" }, { id: "o2", name: "Indiranagar" }];
    rerender(<StaffTable staff={STAFF} roles={ROLES} outlets={outlets} busyStaffId={null} issuedPin={null} onRoleSelected={noop} onIssuePin={noop} onShowPin={noop} onRevokeRequested={noop} onDismissIssuedPin={noop} />);
    expect(screen.getByTestId("staff-scroll-hint").className).toContain("sm:hidden");
  });

  it("shows an empty state with no staff rows", () => {
    render(<StaffTable staff={[]} roles={ROLES} busyStaffId={null} issuedPin={null} onRoleSelected={noop} onIssuePin={noop} onShowPin={noop} onRevokeRequested={noop} onDismissIssuedPin={noop} />);
    expect(screen.getByTestId("staff-empty")).toBeTruthy();
    expect(screen.queryByTestId("staff-table")).toBeNull();
  });

  it("the role dropdown only ever offers the six seeded system roles - no free text", () => {
    render(<StaffTable staff={STAFF} roles={ROLES} busyStaffId={null} issuedPin={null} onRoleSelected={noop} onIssuePin={noop} onShowPin={noop} onRevokeRequested={noop} onDismissIssuedPin={noop} />);
    const select = screen.getByTestId("staff-role-select-s1") as HTMLSelectElement;
    const optionValues = Array.from(select.options).map((o) => o.value);
    expect(optionValues).toEqual(ROLES.map((r) => r.id));
  });

  it("requests a role change with the selected role id, without applying it locally", async () => {
    const onRoleSelected = vi.fn();
    render(<StaffTable staff={STAFF} roles={ROLES} busyStaffId={null} issuedPin={null} onRoleSelected={onRoleSelected} onIssuePin={noop} onShowPin={noop} onRevokeRequested={noop} onDismissIssuedPin={noop} />);

    await userEvent.selectOptions(screen.getByTestId("staff-role-select-s1"), "r-manager");
    expect(onRoleSelected).toHaveBeenCalledWith("s1", "r-manager");
  });

  it("shows Issue PIN for a staff member with no PIN, and Revoke access for one with an active PIN", async () => {
    const onIssuePin = vi.fn();
    const onRevokeRequested = vi.fn();
    render(<StaffTable staff={STAFF} roles={ROLES} busyStaffId={null} issuedPin={null} onRoleSelected={noop} onIssuePin={onIssuePin} onShowPin={noop} onRevokeRequested={onRevokeRequested} onDismissIssuedPin={noop} />);

    expect(screen.queryByTestId("staff-issue-pin-s1")).toBeNull();
    await userEvent.click(screen.getByTestId("staff-revoke-pin-s1"));
    expect(onRevokeRequested).toHaveBeenCalledWith("s1");

    expect(screen.queryByTestId("staff-revoke-pin-s2")).toBeNull();
    expect(screen.queryByTestId("staff-reset-pin-s2")).toBeNull();
    await userEvent.click(screen.getByTestId("staff-issue-pin-s2"));
    expect(onIssuePin).toHaveBeenCalledWith("s2");
  });

  it("offers Show PIN only for an active PIN, and calls back with the id", async () => {
    const onShowPin = vi.fn();
    render(<StaffTable staff={[...STAFF, { ...STAFF[0], id: "s3", pinStatus: "revoked" }]} roles={ROLES} busyStaffId={null} issuedPin={null} onRoleSelected={noop} onIssuePin={noop} onShowPin={onShowPin} onRevokeRequested={noop} onDismissIssuedPin={noop} />);

    await userEvent.click(screen.getByTestId("staff-show-pin-s1"));
    expect(onShowPin).toHaveBeenCalledWith("s1");
    expect(screen.queryByTestId("staff-show-pin-s2")).toBeNull();
    expect(screen.queryByTestId("staff-show-pin-s3")).toBeNull();
  });

  it("offers Reset PIN on an active PIN, which re-issues through the same issue callback", async () => {
    const onIssuePin = vi.fn();
    render(<StaffTable staff={STAFF} roles={ROLES} busyStaffId={null} issuedPin={null} onRoleSelected={noop} onIssuePin={onIssuePin} onShowPin={noop} onRevokeRequested={noop} onDismissIssuedPin={noop} />);

    // PE-19: it asks first - cancelling leaves the PIN alone.
    const confirm = vi.spyOn(window, "confirm").mockReturnValueOnce(false).mockReturnValueOnce(true);
    await userEvent.click(screen.getByTestId("staff-reset-pin-s1"));
    expect(onIssuePin).not.toHaveBeenCalled();
    await userEvent.click(screen.getByTestId("staff-reset-pin-s1"));
    expect(onIssuePin).toHaveBeenCalledWith("s1");
    expect(confirm.mock.calls[0]?.[0]).toContain("stops working");
    confirm.mockRestore();
  });

  it("disables the busy row's controls", () => {
    render(<StaffTable staff={STAFF} roles={ROLES} busyStaffId="s1" issuedPin={null} onRoleSelected={noop} onIssuePin={noop} onShowPin={noop} onRevokeRequested={noop} onDismissIssuedPin={noop} />);
    expect(screen.getByTestId("staff-role-select-s1")).toHaveProperty("disabled", true);
    expect(screen.getByTestId("staff-revoke-pin-s1")).toHaveProperty("disabled", true);
    expect(screen.getByTestId("staff-issue-pin-s2")).toHaveProperty("disabled", false);
  });

  it("shows the issued-PIN chip under the matching row, and dismissing it calls back", async () => {
    const onDismissIssuedPin = vi.fn();
    render(
      <StaffTable
        staff={STAFF}
        roles={ROLES}
        busyStaffId={null}
        issuedPin={{ staffId: "s2", name: "Arjun Rao", pin: "4821" }}
        onRoleSelected={noop}
        onIssuePin={noop} onShowPin={noop}
        onRevokeRequested={noop}
        onDismissIssuedPin={onDismissIssuedPin}
      />,
    );

    expect(screen.queryByTestId("staff-pin-issued-row-s1")).toBeNull();
    expect(screen.getByTestId("staff-pin-issued-row-s2")).toBeTruthy();
    expect(screen.getByTestId("staff-pin-chip-value").textContent).toBe("4821");

    await userEvent.click(screen.getByTestId("staff-pin-chip-dismiss"));
    expect(onDismissIssuedPin).toHaveBeenCalledOnce();
  });
});
