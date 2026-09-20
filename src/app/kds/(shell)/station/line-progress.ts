// Per-line progress on a station card (issue #287): a cook works one item at
// a time, so each line is tapped as it's started and again when it's done.
// The backend has no per-line status, so this lives on the KDS screen itself
// and is kept in localStorage so a reload (or the 5s poll) doesn't lose it.
// Another station's screen won't see these marks - ticket START / READY stay
// the shared, server-side steps.

export type LineProgress = "waiting" | "cooking" | "done";

export type LineProgressMap = Record<string, LineProgress>;

const STORAGE_PREFIX = "restiq.kds.line-progress.";

/** waiting -> cooking -> done -> waiting (a mis-tap is undone by tapping round). */
export function nextLineProgress(current: LineProgress | undefined): LineProgress {
  if (current === "cooking") return "done";
  if (current === "done") return "waiting";
  return "cooking";
}

export function setLineProgress(map: LineProgressMap, lineId: string, next: LineProgress): LineProgressMap {
  const updated = { ...map };
  if (next === "waiting") delete updated[lineId];
  else updated[lineId] = next;
  return updated;
}

/** Drops marks for lines that are no longer on the board, so the store can't grow without end. */
export function pruneLineProgress(map: LineProgressMap, liveLineIds: Iterable<string>): LineProgressMap {
  const live = new Set(liveLineIds);
  const kept: LineProgressMap = {};
  for (const [lineId, progress] of Object.entries(map)) if (live.has(lineId)) kept[lineId] = progress;
  return kept;
}

const storageKey = (stationId: string) => `${STORAGE_PREFIX}${stationId}`;

export function readLineProgress(stationId: string): LineProgressMap {
  try {
    const raw = window.localStorage.getItem(storageKey(stationId));
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    if (!parsed || typeof parsed !== "object") return {};
    const map: LineProgressMap = {};
    for (const [lineId, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (value === "cooking" || value === "done") map[lineId] = value;
    }
    return map;
  } catch {
    return {}; // private mode, blocked storage, or a corrupt value: start clean.
  }
}

export function writeLineProgress(stationId: string, map: LineProgressMap): void {
  try {
    window.localStorage.setItem(storageKey(stationId), JSON.stringify(map));
  } catch {
    // Nothing to do: the marks stay in memory for this screen.
  }
}
