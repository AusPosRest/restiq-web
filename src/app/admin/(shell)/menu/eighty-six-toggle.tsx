"use client";

// "Available" switch (SPEC CAP-4's 86 / out-of-stock toggle, #234): on = on
// sale, off = sold out. Immediate optimistic UI update, rollback toast. Routine
// content edit per the SPEC's audit constraint - no reason prompt. Backend:
// PATCH .../availability, field `available` (verified against
// restiq-backend's items.controller.ts / items.service.ts).
import { useState } from "react";
import { setItemAvailability } from "../../api";
import { useToast } from "../toast";

export function EightySixToggle({
  itemId,
  available,
  itemName,
  onChanged,
}: Readonly<{ itemId: string; available: boolean; itemName: string; onChanged: (next: boolean) => void }>) {
  const [busy, setBusy] = useState(false);
  const pushToast = useToast();

  async function handleToggle() {
    const next = !available;
    onChanged(next);
    setBusy(true);
    try {
      await setItemAvailability(itemId, next);
    } catch {
      onChanged(available);
      pushToast({ kind: "error", message: `Couldn't update ${itemName || "that item"}. Try again.`, onRetry: () => void handleToggle() });
    } finally {
      setBusy(false);
    }
  }

  return (
    <button
      type="button"
      role="switch"
      aria-checked={available}
      aria-label={`${itemName || "This item"} available`}
      data-testid={`item-86-toggle-${itemId}`}
      disabled={busy}
      onClick={(event) => {
        event.stopPropagation();
        void handleToggle();
      }}
      // The 44px-tall tap area wraps the small track; the word under it says the state without relying on colour.
      className="inline-flex min-h-11 min-w-11 flex-col items-center justify-center gap-0.5 rounded-lg px-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
    >
      <span
        aria-hidden="true"
        className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
          // CU-4: the off track stays clearly visible (a grey track + outline), not a lone dot.
          available ? "bg-status-active" : "bg-muted-foreground/40 ring-1 ring-inset ring-muted-foreground/50"
        }`}
      >
        <span className={`inline-block size-3.5 transform rounded-full bg-white transition-transform ${available ? "translate-x-[18px]" : "translate-x-1"}`} />
      </span>
      <span aria-hidden="true" data-testid={`item-86-state-${itemId}`} className={`text-[11px] font-medium ${available ? "text-status-active" : "text-muted-foreground"}`}>
        {available ? "Available" : "Sold out"}
      </span>
    </button>
  );
}
