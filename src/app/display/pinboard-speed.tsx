"use client";

import { useSyncExternalStore } from "react";

// The last few times the Pinboard took to show on this screen, kept in the
// screen's own storage.
const KEY = "oma-pinboard-open-ms";
const KEEP = 20;
const listeners = new Set<() => void>();

function times(raw: string | null): number[] {
  try {
    const list: unknown = JSON.parse(raw ?? "[]");
    return Array.isArray(list) ? list.filter((n): n is number => typeof n === "number" && n >= 0) : [];
  } catch {
    return [];
  }
}

export function notePinboardOpen(ms: number) {
  try {
    localStorage.setItem(KEY, JSON.stringify([...times(localStorage.getItem(KEY)), Math.round(ms)].slice(-KEEP)));
  } catch {
    return;
  }
  listeners.forEach((l) => l());
}

const seconds = (ms: number) => `${(ms / 1000).toFixed(ms < 1000 ? 2 : 1)} s`;

export function PinboardSpeed() {
  const raw = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => {
      try {
        return localStorage.getItem(KEY);
      } catch {
        return null;
      }
    },
    () => null,
  );
  const list = times(raw);
  if (!list.length) return <p className="mt-3 text-[16px] text-[#6b665c]">Opening speed: not timed yet. Switch to another view and back to the Pinboard.</p>;
  const typical = [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];
  return (
    <p className="mt-3 text-[16px] text-[#6b665c]">
      Opening speed: last {seconds(list[list.length - 1])}, typical {seconds(typical)}, slowest {seconds(Math.max(...list))} (last {list.length} {list.length === 1 ? "time" : "times"} on this screen).
    </p>
  );
}
