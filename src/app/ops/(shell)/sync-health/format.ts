// Pure formatting helpers for O8 - unit-tested independently of rendering.

/** "5m ago" / "2h 14m ago" / "50h ago" style relative lag (Voice and Tone: plain, factual). */
export function formatLag(lagSeconds: number): string {
  if (lagSeconds < 60) return "just now";
  const hours = Math.floor(lagSeconds / 3600);
  const minutes = Math.floor((lagSeconds % 3600) / 60);
  if (hours === 0) return `${minutes}m ago`;
  if (minutes === 0) return `${hours}h ago`;
  return `${hours}h ${minutes}m ago`;
}

export function formatClockSkew(seconds: number): string {
  const sign = seconds > 0 ? "+" : seconds < 0 ? "-" : "";
  return `${sign}${Math.abs(seconds)}s`;
}

/** "Updated ... ago" age of the snapshot: "42s ago", "5 min ago", "2 h ago". */
export function formatAge(seconds: number): string {
  if (seconds < 60) return `${seconds}s ago`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)} min ago`;
  return `${Math.floor(seconds / 3600)} h ago`;
}
