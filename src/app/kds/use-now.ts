"use client";

// The one 1s "now" tick every KDS screen shares (issue #281): it recomputes
// each card's ageing colour and elapsed clock between the 5s polls, so
// urgency never waits for a fetch (EXPERIENCE.md).
import { useEffect, useState } from "react";

const NOW_TICK_MS = 1_000;

export function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), NOW_TICK_MS);
    return () => clearInterval(id);
  }, []);
  return now;
}
