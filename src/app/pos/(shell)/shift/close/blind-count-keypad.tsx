"use client";

// P12 step 1 (EXPERIENCE.md's BlindCountKeypad component pattern): counted-
// amount entry only. There is no expected-amount field anywhere in this
// component's props, state, or render output - not grayed out, not blurred,
// simply never present - matching DESIGN.md's exact wording ("visually
// absent... until the counted amount is submitted"). See
// close-shift-screen.tsx's file header for how the parent enforces the
// network side of that same rule.
//
// restiq-web#495: "Submit count" opens a confirm that repeats the keyed
// amount; only its confirm button calls onSubmit. Still no expected amount.
import { Dialog } from "radix-ui";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { AmountKeypad } from "../amount-keypad";
import { appendEntryKey, entryToMinor, formatMinor, validateCountedCash } from "../shift-state";

export interface BlindCountKeypadProps {
  digits: string;
  onDigitsChange: (digits: string) => void;
  busy: boolean;
  error: string | null;
  currency: string;
  onSubmit: (countedCashMinor: number) => void;
}

export function BlindCountKeypad({ digits, onDigitsChange, busy, error, currency, onSubmit }: Readonly<BlindCountKeypadProps>) {
  const validationError = validateCountedCash(digits);
  const [confirming, setConfirming] = useState(false);
  const amount = formatMinor(entryToMinor(digits), currency);
  // While the confirm is open the error shows inside it, so a failed close stays visible.
  const errorNode = error && (
    <p role="alert" data-testid="blind-count-error" className="text-sm text-status-alert">
      {error}
    </p>
  );

  return (
    <div data-testid="blind-count-keypad" className="mx-auto flex max-w-md flex-1 flex-col items-center justify-center gap-6 text-center">
      <div>
        <h1 className="font-headline text-2xl font-semibold">Count the drawer</h1>
        <p className="mt-1 text-sm text-muted-foreground">Count cash before viewing expected total.</p>
      </div>

      <AmountKeypad
        testId="blind-count"
        digits={digits}
        disabled={busy}
        currency={currency}
        onDigit={(digit) => onDigitsChange(appendEntryKey(digits, digit))}
        onDecimal={() => onDigitsChange(appendEntryKey(digits, "."))}
        onBackspace={() => onDigitsChange(digits.slice(0, -1))}
        onClear={() => onDigitsChange("")}
      />

      {!confirming && errorNode}

      <Button size="lg" data-testid="blind-count-submit" disabled={busy || validationError !== null} onClick={() => setConfirming(true)}>
        {busy ? "Submitting..." : "Submit count"}
      </Button>

      <Dialog.Root open={confirming} onOpenChange={(next) => !next && !busy && setConfirming(false)}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-40 bg-black/60" />
          <Dialog.Content
            data-testid="blind-count-confirm"
            className="pos-theme fixed left-1/2 top-1/2 z-50 w-full max-w-md -translate-x-1/2 -translate-y-1/2 max-h-[calc(100dvh-1rem)] overflow-y-auto rounded-lg border border-border/60 bg-popover p-6 text-foreground shadow-xl"
          >
            <Dialog.Title className="font-headline text-lg font-semibold">Submit counted cash?</Dialog.Title>
            <Dialog.Description className="mt-2 text-sm text-muted-foreground">
              You counted <span className="font-semibold text-foreground">{amount}</span>. This closes the shift and cannot be changed.
            </Dialog.Description>
            {errorNode && <div className="mt-3">{errorNode}</div>}
            <div className="mt-4 flex justify-end gap-2">
              <Button type="button" variant="secondary" data-testid="blind-count-confirm-cancel" disabled={busy} onClick={() => setConfirming(false)}>
                Go back
              </Button>
              <Button type="button" data-testid="blind-count-confirm-submit" disabled={busy} onClick={() => onSubmit(entryToMinor(digits))}>
                {busy ? "Submitting..." : `Submit ${amount}`}
              </Button>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}
