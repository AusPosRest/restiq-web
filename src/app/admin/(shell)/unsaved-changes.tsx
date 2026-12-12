"use client";

// Issue #543: unsaved edits are never thrown away silently. A form that has
// unsaved edits calls useUnsavedChanges(dirty): the browser then asks before a
// reload or tab close, and in-app navigation (settings tabs, outlet switcher)
// can check hasUnsavedChanges() and ask with DiscardChangesDialog first.
import { Dialog } from "radix-ui";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";

const dirtyForms = new Set<symbol>();

export function hasUnsavedChanges(): boolean {
  return dirtyForms.size > 0;
}

function warnBeforeUnload(event: BeforeUnloadEvent) {
  event.preventDefault();
  // Older browsers only show the prompt when returnValue is set.
  event.returnValue = "";
}

export function useUnsavedChanges(dirty: boolean) {
  useEffect(() => {
    if (!dirty) return;
    const token = Symbol("unsaved-form");
    dirtyForms.add(token);
    window.addEventListener("beforeunload", warnBeforeUnload);
    return () => {
      dirtyForms.delete(token);
      window.removeEventListener("beforeunload", warnBeforeUnload);
    };
  }, [dirty]);
}

// Runs `leave` at once when nothing is dirty; otherwise asks first.
export function useConfirmLeave() {
  const [pending, setPending] = useState<(() => void) | null>(null);
  const guard = (leave: () => void) => {
    if (hasUnsavedChanges()) setPending(() => leave);
    else leave();
  };
  const dialog = (
    <DiscardChangesDialog
      open={pending !== null}
      onKeep={() => setPending(null)}
      onDiscard={() => {
        const leave = pending;
        setPending(null);
        leave?.();
      }}
    />
  );
  return { guard, dialog };
}

export function DiscardChangesDialog({ open, onKeep, onDiscard }: Readonly<{ open: boolean; onKeep: () => void; onDiscard: () => void }>) {
  return (
    <Dialog.Root open={open} onOpenChange={(next) => !next && onKeep()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/60" />
        <Dialog.Content
          data-testid="discard-changes-dialog"
          className="admin-theme fixed left-1/2 top-1/2 z-50 w-full max-w-md -translate-x-1/2 -translate-y-1/2 rounded-lg border border-border/60 bg-popover p-6 text-foreground shadow-xl"
        >
          <Dialog.Title className="font-headline text-lg font-semibold">Discard your changes?</Dialog.Title>
          <Dialog.Description className="mt-2 text-sm text-muted-foreground">You have edits that are not saved yet.</Dialog.Description>
          <div className="mt-4 flex justify-end gap-2">
            <Button type="button" variant="secondary" className="min-h-11 sm:min-h-0" data-testid="discard-changes-keep" autoFocus onClick={onKeep}>
              Keep editing
            </Button>
            <Button type="button" className="min-h-11 sm:min-h-0" data-testid="discard-changes-confirm" onClick={onDiscard}>
              Discard changes
            </Button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
