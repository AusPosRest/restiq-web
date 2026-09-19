"use client";

// FloorTile view (DESIGN.md component patterns): "floor-map tile: number,
// seat count, status color, elapsed time" - now backed by live-floor-state's
// richer per-order tile (issue #268), not just the bare table status. Color
// is the primary signal but never the only one (Accessibility Floor): every
// tile also renders FLOOR_TILE_STATE_LABEL as visible text, and an aged
// order gets a red ring on top of its state color, not a color swap alone.
import { Clock } from "lucide-react";
import { formatMinor } from "../shift/shift-state";
import { FLOOR_TILE_STATE_LABEL, formatElapsed, type FloorTile, type FloorTileState } from "./live-floor-state";

const STATE_CLASS: Record<FloorTileState, string> = {
  available: "border-2 border-status-available bg-transparent text-status-available",
  open: "border-2 border-status-occupied bg-transparent text-status-occupied",
  in_kitchen: "border border-status-occupied bg-status-occupied text-white",
  ready: "border border-status-available bg-status-available text-black motion-safe:animate-pulse",
  served: "border border-status-occupied/40 bg-transparent text-status-occupied/70",
  unclaimed: "border-2 border-status-reserved bg-transparent text-status-reserved",
};

export function TableTile({ tile, onTap }: Readonly<{ tile: FloorTile; onTap: () => void }>) {
  const id = tile.table.id;
  return (
    <button
      type="button"
      data-testid={`table-tile-${id}`}
      data-status={tile.state}
      onClick={onTap}
      className={`relative flex min-h-24 min-w-24 flex-col items-center justify-center gap-1 rounded-lg p-3 text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${STATE_CLASS[tile.state]} ${tile.aged ? "ring-2 ring-status-alert" : ""}`}
    >
      {tile.isMine && (
        <span className="absolute right-1.5 top-1.5 rounded-full bg-primary px-1.5 py-0.5 text-[10px] font-semibold uppercase text-primary-foreground">
          You
        </span>
      )}
      <span className="font-headline text-lg font-semibold">{tile.table.label}</span>
      <span data-testid={`table-tile-status-${id}`} className="font-label text-xs font-semibold uppercase tracking-wider opacity-90">
        {FLOOR_TILE_STATE_LABEL[tile.state]}
      </span>
      {tile.state === "available" ? (
        <span className="text-xs tabular-nums opacity-80">{tile.table.seatCapacity} seats</span>
      ) : (
        <>
          {tile.elapsedMinutes !== null && (
            <span
              data-testid={`table-tile-elapsed-${id}`}
              className={`flex items-center gap-1 text-xs tabular-nums opacity-90 ${tile.aged ? "text-status-alert" : ""}`}
            >
              <Clock className="size-3" aria-hidden="true" />
              {formatElapsed(tile.elapsedMinutes)}
            </span>
          )}
          {tile.totalMinor !== null && (
            <span data-testid={`table-tile-total-${id}`} className="text-xs font-semibold tabular-nums opacity-90">
              {formatMinor(tile.totalMinor)}
            </span>
          )}
        </>
      )}
    </button>
  );
}
