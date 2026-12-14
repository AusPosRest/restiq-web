"use client";

// restiq-web#473: a menu tap made while the last one is still on the network
// waits its turn instead of being dropped (five fast taps on a 400 ms network
// gave quantity 3). Once the screen is idle again - and has re-rendered with
// the order the last request returned - the waiting taps go out, repeat taps on
// one item as a single quantity change. A failed request drops what was waiting
// so one error doesn't turn into a burst of them.
import { useEffect, useRef } from "react";

export function useQueuedTaps<T extends { id: string }>(idle: boolean, failed: boolean, run: (item: T, count: number) => void): (item: T) => void {
  const queued = useRef<T[]>([]);
  const latestRun = useRef(run);
  useEffect(() => {
    latestRun.current = run;
  });
  useEffect(() => {
    if (failed) queued.current = [];
    const [first] = queued.current;
    if (!idle || !first) return;
    const count = queued.current.filter((item) => item.id === first.id).length;
    queued.current = queued.current.filter((item) => item.id !== first.id);
    latestRun.current(first, count);
  });
  return (item) => {
    queued.current.push(item);
  };
}
