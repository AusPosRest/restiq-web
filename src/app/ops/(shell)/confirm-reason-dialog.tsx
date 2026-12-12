"use client";

// The confirm-modal-with-required-reason (EXPERIENCE.md): every audited
// mutation passes through here. Names the object and consequence, requires a
// reason (it travels to the audit event), and puts the verb on the button -
// critical red for destructive actions, amber otherwise.
import { Dialog } from "radix-ui";
import { useState } from "react";
import { Button } from "@/components/ui/button";

export interface ConfirmReasonDialogProps {
  open: boolean;
  title: string;
  description: React.ReactNode;
  verb: string;
  destructive?: boolean;
  busy?: boolean;
  /** Extra guard for irreversible actions: submit stays disabled until this is checked too. */
  confirmCheckboxLabel?: string;
  /** Set false for a plain yes/no question that is not audited - hides the reason box. */
  reasonRequired?: boolean;
  cancelLabel?: string;
  onCancel: () => void;
  onConfirm: (reason: string) => void;
}

export function ConfirmReasonDialog(props: Readonly<ConfirmReasonDialogProps>) {
  // Remount the body per open so the reason never leaks between confirmations.
  return props.open ? <DialogBody key="open" {...props} /> : null;
}

function DialogBody({
  title,
  description,
  verb,
  destructive,
  busy,
  confirmCheckboxLabel,
  reasonRequired = true,
  cancelLabel = "Cancel",
  onCancel,
  onConfirm,
}: Readonly<ConfirmReasonDialogProps>) {
  const [reason, setReason] = useState("");
  const [checked, setChecked] = useState(false);
  const trimmed = reason.trim();
  const canSubmit = (trimmed !== "" || !reasonRequired) && (!confirmCheckboxLabel || checked) && !busy;

  return (
    <Dialog.Root open onOpenChange={(next) => !next && !busy && onCancel()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/60" />
        <Dialog.Content
          data-testid="confirm-dialog"
          className="ops-theme fixed left-1/2 top-1/2 z-50 w-full max-w-md -translate-x-1/2 -translate-y-1/2 rounded-lg border border-border/60 bg-popover p-6 text-foreground shadow-xl"
        >
          <Dialog.Title className="font-headline text-lg font-semibold">{title}</Dialog.Title>
          <Dialog.Description className="mt-2 text-sm text-muted-foreground">{description}</Dialog.Description>

          <form
            className="mt-4"
            onSubmit={(event) => {
              event.preventDefault();
              if (canSubmit) onConfirm(trimmed);
            }}
          >
            {reasonRequired && (
              <>
                <label
                  htmlFor="confirm-reason"
                  className="font-label mb-1.5 block text-xs font-semibold uppercase tracking-wider text-muted-foreground"
                >
                  Reason (recorded in the audit trail)
                </label>
                <textarea
                  id="confirm-reason"
                  data-testid="confirm-reason"
                  value={reason}
                  rows={2}
                  maxLength={500}
                  autoFocus
                  placeholder="Why is this change being made?"
                  onChange={(event) => setReason(event.target.value)}
                  className="w-full resize-none rounded-lg border border-border bg-input px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
              </>
            )}
            {confirmCheckboxLabel && (
              <label className="mt-3 flex items-start gap-2 text-sm text-foreground">
                <input
                  type="checkbox"
                  data-testid="confirm-checkbox"
                  checked={checked}
                  onChange={(event) => setChecked(event.target.checked)}
                  className="mt-0.5 size-4 rounded border-border focus-visible:ring-2 focus-visible:ring-ring"
                />
                {confirmCheckboxLabel}
              </label>
            )}
            <div className="mt-4 flex justify-end gap-2">
              <Button type="button" variant="secondary" data-testid="confirm-cancel" disabled={busy} onClick={onCancel}>
                {cancelLabel}
              </Button>
              <Button
                type="submit"
                data-testid="confirm-submit"
                disabled={!canSubmit}
                className={destructive ? "bg-status-critical text-white hover:bg-status-critical/90" : undefined}
              >
                {busy ? "Working..." : verb}
              </Button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
