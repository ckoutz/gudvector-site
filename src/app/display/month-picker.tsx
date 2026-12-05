"use client";

import { useEffect, useRef, useState } from "react";
import type { Theme } from "./counter";
import { CloseX } from "./close-x";

const SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// Tapping the Month title: pick a month and year to jump straight there.
export function MonthPicker({ shown, today, theme, onPick, onClose }: { shown: string; today: string; theme: Theme; onPick: (month: string) => void; onClose: () => void }) {
  const [year, setYear] = useState(Number(shown.slice(0, 4)));
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => box.current?.querySelector<HTMLButtonElement>("[aria-pressed=true]")?.focus(), []);
  const now = Number(today.slice(0, 4));
  const round = "flex h-12 w-12 items-center justify-center rounded-full border text-[26px] leading-none disabled:opacity-35";
  const line = { borderColor: theme.line, background: theme.panel, color: theme.ink };
  return (
    <div className="fixed inset-0 z-[75] flex items-center justify-center bg-black/40 p-4" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={box} role="dialog" aria-modal="true" aria-label="Pick a month" className="w-[min(440px,94vw)] rounded-2xl border p-5 shadow-2xl" style={{ background: theme.panel, borderColor: theme.line, color: theme.ink }}>
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="text-[22px] font-bold">Go to a month</h2>
          <CloseX onClose={onClose} className="" />
        </div>
        <div className="mb-4 flex items-center justify-between">
          <button type="button" aria-label="Previous year" disabled={year <= now - 10} onClick={() => setYear((y) => y - 1)} className={round} style={line}>‹</button>
          <span className="text-[24px] font-bold tabular-nums">{year}</span>
          <button type="button" aria-label="Next year" disabled={year >= now + 10} onClick={() => setYear((y) => y + 1)} className={round} style={line}>›</button>
        </div>
        <div className="grid grid-cols-4 gap-2">
          {SHORT.map((name, i) => {
            const month = `${year}-${String(i + 1).padStart(2, "0")}`;
            const on = month === shown.slice(0, 7);
            const current = month === today.slice(0, 7);
            return (
              <button
                key={name}
                type="button"
                aria-pressed={on}
                onClick={() => onPick(month)}
                className="min-h-12 rounded-xl border text-[18px]"
                style={on ? { background: theme.ink, borderColor: theme.ink, color: theme.panel, fontWeight: 700 } : { ...line, fontWeight: current ? 700 : 400, borderWidth: current ? 2 : 1 }}
              >
                {name}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
