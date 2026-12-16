"use client";

// Staff list (T7): name/email, a per-row role dropdown constrained to the
// tenant's seeded roles, and PIN issue/revoke. Role change and PIN revoke are
// both security-relevant (SPEC constraints; EXPERIENCE.md: pessimistic with a
// confirm step) - this component only requests those actions; the confirm
// dialog and the actual mutation live in staff.tsx so one dialog instance is
// shared across every row (mirrors menu-table.tsx's price-change-dialog use).
import { Eye, KeyRound, Users } from "lucide-react";
import { Fragment } from "react";
import { PaginationControls, usePagination } from "@/components/pagination";
import { Button } from "@/components/ui/button";
import { StaffPinChip } from "./pin-chip";
import type { OutletOption } from "./outlet-picker";
import { outletsLabel, staffFullName, type PinStatus, type RoleView, type StaffView } from "./staff-state";

const PIN_STATUS_LABELS: Record<PinStatus, string> = { active: "Active", none: "No PIN", revoked: "Revoked" };
const PIN_STATUS_STYLES: Record<PinStatus, string> = {
  active: "border-status-active/50 bg-status-active/10 text-status-active",
  none: "border-border/60 bg-card/50 text-muted-foreground",
  revoked: "border-status-error/50 bg-status-error/10 text-status-error",
};

const SELECT_CLASSES =
  "h-9 rounded-lg border border-border bg-input px-2.5 text-sm text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50";

export interface IssuedPinView {
  staffId: string;
  name: string;
  pin: string;
  /** Helper line under the name; the chip's default covers a freshly issued PIN. */
  note?: string;
}

export interface StaffTableProps {
  staff: readonly StaffView[];
  roles: readonly RoleView[];
  /** restiq-backend#197: the Outlets column shows only when there is more than one. */
  outlets?: readonly OutletOption[];
  busyStaffId: string | null;
  issuedPin: IssuedPinView | null;
  onRoleSelected: (staffId: string, roleId: string) => void;
  onIssuePin: (staffId: string) => void;
  onShowPin: (staffId: string) => void;
  onRevokeRequested: (staffId: string) => void;
  onDismissIssuedPin: () => void;
  onEditOutlets?: (staffId: string) => void;
}

export function StaffTable({
  staff,
  roles,
  outlets = [],
  busyStaffId,
  issuedPin,
  onRoleSelected,
  onIssuePin,
  onShowPin,
  onRevokeRequested,
  onDismissIssuedPin,
  onEditOutlets,
}: Readonly<StaffTableProps>) {
  const pager = usePagination(staff);
  const showOutlets = outlets.length > 1;
  if (staff.length === 0) {
    return (
      <div data-testid="staff-empty" className="flex flex-col items-center gap-2 rounded-lg border border-dashed border-border/60 bg-card/50 px-8 py-16 text-center">
        <Users className="size-8 text-muted-foreground" aria-hidden="true" />
        <p className="font-headline text-lg font-medium">No staff yet</p>
        <p className="max-w-sm text-sm text-muted-foreground">Add your first team member to give them access to the till.</p>
      </div>
    );
  }

  // PE-27: on a phone Email and the POS PIN column step aside (and the PIN buttons stack) so the actions fit.
  return (
    <>
    {/* The Outlets column can still push a phone past its width. */}
    {showOutlets && (
      <p className="mb-2 text-xs text-muted-foreground sm:hidden" data-testid="staff-scroll-hint">
        Swipe the table sideways to see every column.
      </p>
    )}
    <div className="overflow-x-auto rounded-lg border border-border/40 bg-card">
      <table className="w-full text-sm" data-testid="staff-table">
        <thead>
          <tr className="h-12 border-b border-border/40">
            <th className="font-label px-2 text-left sm:px-4 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Name</th>
            <th className="font-label hidden px-4 text-left text-xs font-semibold uppercase tracking-wider text-muted-foreground sm:table-cell">Email</th>
            <th className="font-label px-2 text-left sm:px-4 text-xs font-semibold uppercase tracking-wider text-muted-foreground">System Role</th>
            {showOutlets && <th className="font-label px-2 text-left sm:px-4 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Outlets</th>}
            <th className="font-label hidden px-4 text-left text-xs font-semibold uppercase tracking-wider text-muted-foreground sm:table-cell">POS PIN</th>
            <th className="font-label px-2 text-left sm:px-4 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Actions</th>
          </tr>
        </thead>
        <tbody>
          {pager.items.map((member) => {
            const busy = busyStaffId === member.id;
            return (
              <Fragment key={member.id}>
                <tr data-testid={`staff-row-${member.id}`} className="h-14 border-b border-border/20 last:border-b-0">
                  <td className="px-2 font-medium sm:px-4">
                    {staffFullName(member)}
                    {/* On a phone the POS PIN column steps aside; its status sits under the name instead. */}
                    <span
                      data-testid={`staff-pin-status-phone-${member.id}`}
                      className={`font-label mt-1 flex w-fit items-center rounded-[6px] border px-2 py-0.5 text-xs font-semibold uppercase tracking-wider sm:hidden ${PIN_STATUS_STYLES[member.pinStatus]}`}
                    >
                      {PIN_STATUS_LABELS[member.pinStatus]}
                    </span>
                  </td>
                  <td className="hidden px-4 text-muted-foreground sm:table-cell">{member.email}</td>
                  <td className="px-2 sm:px-4">
                    <label className="sr-only" htmlFor={`staff-role-${member.id}`}>
                      {staffFullName(member)}&apos;s role
                    </label>
                    <select
                      id={`staff-role-${member.id}`}
                      data-testid={`staff-role-select-${member.id}`}
                      value={member.roleId}
                      disabled={busy}
                      onChange={(event) => onRoleSelected(member.id, event.target.value)}
                      className={SELECT_CLASSES}
                    >
                      {roles.map((role) => (
                        <option key={role.id} value={role.id}>
                          {role.name}
                        </option>
                      ))}
                    </select>
                  </td>
                  {showOutlets && (
                    <td className="px-2 sm:px-4">
                      <button
                        type="button"
                        data-testid={`staff-outlets-${member.id}`}
                        disabled={busy}
                        onClick={() => onEditOutlets?.(member.id)}
                        className="text-left text-primary underline-offset-4 hover:underline disabled:opacity-50"
                      >
                        {outletsLabel(member.outletIds, outlets)}
                      </button>
                    </td>
                  )}
                  <td className="hidden px-4 sm:table-cell">
                    <span
                      data-testid={`staff-pin-status-${member.id}`}
                      className={`font-label inline-flex items-center rounded-[6px] border px-2 py-0.5 text-xs font-semibold uppercase tracking-wider ${PIN_STATUS_STYLES[member.pinStatus]}`}
                    >
                      {PIN_STATUS_LABELS[member.pinStatus]}
                    </span>
                  </td>
                  <td className="px-2 py-2 sm:px-4">
                    {member.pinStatus === "active" ? (
                      <div className="flex flex-col items-start gap-1 sm:flex-row sm:flex-wrap sm:items-center sm:gap-2">
                        {/* Show PIN reveals the current one. PINs set before restiq-backend#344 have no readable copy and need one Reset (#204). */}
                        <Button variant="secondary" size="sm" data-testid={`staff-show-pin-${member.id}`} disabled={busy} onClick={() => onShowPin(member.id)}>
                          <Eye aria-hidden="true" /> Show PIN
                        </Button>
                        <Button
                          variant="secondary"
                          size="sm"
                          data-testid={`staff-reset-pin-${member.id}`}
                          disabled={busy}
                          // PE-19: resetting stops the current PIN working at once - ask first.
                          onClick={() => window.confirm(`Reset ${member.name}'s PIN? Their current PIN stops working straight away.`) && onIssuePin(member.id)}
                        >
                          <KeyRound aria-hidden="true" /> Reset PIN
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="text-status-error hover:text-status-error"
                          data-testid={`staff-revoke-pin-${member.id}`}
                          disabled={busy}
                          onClick={() => onRevokeRequested(member.id)}
                        >
                          Revoke access
                        </Button>
                      </div>
                    ) : (
                      <Button variant="secondary" size="sm" data-testid={`staff-issue-pin-${member.id}`} disabled={busy} onClick={() => onIssuePin(member.id)}>
                        <KeyRound aria-hidden="true" /> Issue PIN
                      </Button>
                    )}
                  </td>
                </tr>
                {issuedPin?.staffId === member.id && (
                  <tr data-testid={`staff-pin-issued-row-${member.id}`} className="border-b border-border/20 last:border-b-0">
                    <td colSpan={showOutlets ? 6 : 5} className="px-4 py-3">
                      <StaffPinChip name={issuedPin.name} pin={issuedPin.pin} note={issuedPin.note} onDismiss={onDismissIssuedPin} />
                    </td>
                  </tr>
                )}
              </Fragment>
            );
          })}
        </tbody>
      </table>
      <PaginationControls pager={pager} testId="staff-pagination" />
    </div>
    </>
  );
}
