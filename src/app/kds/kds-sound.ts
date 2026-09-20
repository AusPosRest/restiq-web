"use client";

// Sound alerts for the kitchen (issue #281): a two-tone chime when a new
// ticket lands. Off until a cook turns it on - browsers only allow audio
// after a tap, and the toggle IS that tap. Remembered per browser; if storage
// is blocked the choice just lasts until reload. Module-level store so the
// header toggle and whichever screen detects a new ticket share one source.
import { useSyncExternalStore } from "react";

const KEY = "kds:sound";
const listeners = new Set<() => void>();
let override: boolean | null = null;
let audio: AudioContext | null = null;

export function soundEnabled(): boolean {
  if (override !== null) return override;
  try {
    return localStorage.getItem(KEY) === "on";
  } catch {
    return false;
  }
}

export function setSoundEnabled(on: boolean): void {
  override = on;
  try {
    localStorage.setItem(KEY, on ? "on" : "off");
  } catch {
    // storage blocked - the toggle lasts until reload
  }
  listeners.forEach((listener) => listener());
  if (on) playChime();
}

export function useSoundEnabled(): boolean {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    soundEnabled,
    () => false,
  );
}

export function playChime(): void {
  if (!soundEnabled()) return;
  try {
    const ctx = (audio ??= new AudioContext());
    void ctx.resume();
    [880, 660].forEach((frequency, i) => {
      const start = ctx.currentTime + i * 0.18;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = frequency;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.3, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.16);
      osc.connect(gain).connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.18);
    });
  } catch {
    // no audio available - the board stays visual-only
  }
}
