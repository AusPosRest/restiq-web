"use client";

// The floor's status and floor filters behind one icon button (issue #276):
// four rows of chips pushed the tables a full screen down. The active filters
// are still visible - the button turns solid with a count, and "Clear" resets.
import { useEffect, useState } from "react";
import { SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { FloorFilter } from "./live-floor-state";

const FILTERS: { key: FloorFilter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "mine", label: "Mine" },
  { key: "needs_action", label: "Needs action" },
];

export interface FloorFilterMenuProps {
  filter: FloorFilter;
  onFilter: (filter: FloorFilter) => void;
  counts: Record<FloorFilter, number>;
  floors: readonly { floorId: string; floorName: string }[];
  selectedFloor: string | null;
  onFloor: (floorId: string | null) => void;
}

export function FloorFilterMenu({ filter, onFilter, counts, floors, selectedFloor, onFloor }: Readonly<FloorFilterMenuProps>) {
  const [open, setOpen] = useState(false);
  const activeCount = (filter === "all" ? 0 : 1) + (selectedFloor === null ? 0 : 1);

  useEffect(() => {
    if (!open) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open]);

  return (
    <div className="relative">
      <Button
        type="button"
        size="sm"
        variant={activeCount > 0 ? "default" : "outline"}
        aria-haspopup="true"
        aria-expanded={open}
        data-testid="floor-filter-toggle"
        onClick={() => setOpen((v) => !v)}
        className="min-h-9 gap-2"
      >
        <SlidersHorizontal className="size-4" aria-hidden="true" />
        Filter
        {activeCount > 0 && (
          <span data-testid="floor-filter-count" className="rounded-full bg-background/30 px-1.5 text-xs tabular-nums">
            {activeCount}
          </span>
        )}
      </Button>

      {open && (
        <>
          {/* Decorative click-away layer - Escape and the Filter button are the accessible ways to close. */}
          <button type="button" aria-hidden="true" tabIndex={-1} data-testid="floor-filter-backdrop" onClick={() => setOpen(false)} className="fixed inset-0 z-20 cursor-default" />
          <div
            role="group"
            aria-label="Filter tables"
            data-testid="floor-filter-menu"
            className="absolute right-0 top-full z-30 mt-2 flex w-72 max-w-[calc(100vw-2rem)] flex-col gap-4 rounded-lg border border-border bg-card p-4 shadow-lg"
          >
            <div className="flex flex-col gap-2">
              <p className="font-label text-xs font-semibold uppercase tracking-wider text-muted-foreground">Show</p>
              <div className="flex flex-wrap gap-2">
                {FILTERS.map(({ key, label }) => (
                  <Button key={key} type="button" size="sm" variant={filter === key ? "default" : "outline"} data-testid={`floor-filter-${key}`} onClick={() => onFilter(key)}>
                    {label} ({counts[key]})
                  </Button>
                ))}
              </div>
            </div>

            {floors.length > 1 && (
              <div className="flex flex-col gap-2">
                <p className="font-label text-xs font-semibold uppercase tracking-wider text-muted-foreground">Floor</p>
                <div className="flex flex-wrap gap-2">
                  <Button type="button" size="sm" variant={selectedFloor === null ? "default" : "outline"} data-testid="floor-chip-all" onClick={() => onFloor(null)}>
                    All floors
                  </Button>
                  {floors.map((f) => (
                    <Button
                      key={f.floorId}
                      type="button"
                      size="sm"
                      variant={selectedFloor === f.floorId ? "default" : "outline"}
                      data-testid={`floor-chip-${f.floorId}`}
                      onClick={() => onFloor(f.floorId)}
                    >
                      {f.floorName}
                    </Button>
                  ))}
                </div>
              </div>
            )}

            {activeCount > 0 && (
              <button
                type="button"
                data-testid="floor-filter-clear"
                onClick={() => {
                  onFilter("all");
                  onFloor(null);
                }}
                className="self-start text-sm text-primary underline-offset-4 hover:underline"
              >
                Clear filters
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
}
