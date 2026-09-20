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

/** Every station's marks on this browser, merged (issue #288: Expo shows the same per-item state the station screen does). */
export function readAllLineProgress(): LineProgressMap {
  const merged: LineProgressMap = {};
  try {
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i);
      if (key?.startsWith(STORAGE_PREFIX)) Object.assign(merged, readLineProgress(key.slice(STORAGE_PREFIX.length)));
    }
  } catch {
    // Blocked storage: Expo just shows no marks.
  }
  return merged;
}

/** How many of a ticket's real (non-voided) lines are done, and how many there are. A ticket with nothing to cook counts as done. */
export function doneCount(lines: readonly { id: string; voided: boolean }[], map: LineProgressMap): { done: number; total: number } {
  const real = lines.filter((line) => !line.voided);
  return { done: real.filter((line) => map[line.id] === "done").length, total: real.length };
}
