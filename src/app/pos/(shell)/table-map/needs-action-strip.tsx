"use client";

// The floor's "needs action" strip (issue #268): buildAttention's ordered
// ready/unclaimed/aged list, one tap-target per item so a cashier can jump
// straight to the table without hunting the grid. Horizontal scroll on
// phones rather than wrapping - EXPERIENCE.md's phone layouts favor a single
// scannable row over a tall stack for a short, glanceable list like this.
import { BellRing, QrCode, Timer } from "lucide-react";
import type { AttentionItem } from "./live-floor-state";

const KIND_ICON = { ready: BellRing, unclaimed: QrCode, aged: Timer } as const;
const KIND_CLASS = {
  ready: "border-status-available text-status-available",
  unclaimed: "border-status-reserved text-status-reserved",
  aged: "border-status-alert text-status-alert",
} as const;

export function NeedsActionStrip({ items, onSelect }: Readonly<{ items: readonly AttentionItem[]; onSelect: (item: AttentionItem) => void }>) {
  if (items.length === 0) return null;

  return (
    <div data-testid="needs-action-strip" role="region" aria-label="Needs action" className="flex gap-2 overflow-x-auto pb-1">
      {items.map((item) => {
        const Icon = KIND_ICON[item.kind];
        return (
          <button
            key={item.tableId}
            type="button"
            data-testid={`needs-action-${item.tableId}`}
            onClick={() => onSelect(item)}
            className={`flex shrink-0 items-center gap-2 rounded-lg border bg-card px-3 py-2 text-left text-xs font-semibold ${KIND_CLASS[item.kind]}`}
          >
            <Icon className="size-4 shrink-0" aria-hidden="true" />
            <span className="whitespace-nowrap">{item.text}</span>
            <span className="whitespace-nowrap underline">{item.actionLabel}</span>
          </button>
        );
      })}
    </div>
  );
}
