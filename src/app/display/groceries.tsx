"use client";

import { useState } from "react";
import type { DisplayGrocery } from "@/lib/household";
import type { Theme } from "./counter";

const SERIF = { fontFamily: "Georgia, 'Times New Roman', serif" };

// The shared grocery list in the side column: tap a line to check it off, like chores.
// onSaved hands a saved change to the screen's own copy, so a view switch keeps it.
export function Groceries({ server, theme, onTouch, onSaved }: {
  server: DisplayGrocery[]; theme: Theme; onTouch: () => void;
  onSaved?: (f: (lines: DisplayGrocery[]) => DisplayGrocery[]) => void;
}) {
  const [added, setAdded] = useState<DisplayGrocery[]>([]);
  const [ticks, setTicks] = useState<Record<string, boolean>>({});
  const [cleared, setCleared] = useState(false);
  const [text, setText] = useState("");
  const [failed, setFailed] = useState(false);
  // Each poll from GVAS is the truth again, including ticks and clears from other screens.
  const snapshot = server.map((g) => `${g.id}:${g.done_at ?? ""}`).join("|");
  const [base, setBase] = useState(snapshot);
  if (snapshot !== base) {
    setBase(snapshot);
    setTicks({});
    setCleared(false);
  }
  const seen = new Set(server.map((g) => g.id));
  // Once GVAS lists a line added here, it alone says what the line looks like.
  if (added.some((g) => seen.has(g.id))) setAdded(added.filter((g) => !seen.has(g.id)));
  const done = (g: DisplayGrocery) => (g.id in ticks ? ticks[g.id] : Boolean(g.done_at));
  const items = [...server, ...added.filter((g) => !seen.has(g.id))].filter((g) => !(cleared && done(g)));
  const open = items.filter((g) => !done(g));
  const checked = items.filter(done);

  const tick = async (g: DisplayGrocery) => {
    onTouch();
    const next = !done(g);
    setTicks((t) => ({ ...t, [g.id]: next }));
    setCleared(false);
    const res = await fetch(`/display/groceries/${encodeURIComponent(g.id)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ done: next }),
    }).catch(() => null);
    if (!res?.ok) {
      setTicks((t) => ({ ...t, [g.id]: !next }));
      setFailed(true);
      return;
    }
    const at = next ? new Date().toISOString() : null;
    onSaved?.((lines) => lines.map((x) => (x.id === g.id ? { ...x, done_at: at } : x)));
  };

  const add = async () => {
    const line = text.trim();
    if (!line) return;
    onTouch();
    setFailed(false);
    const res = await fetch("/display/groceries", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: line }) }).catch(() => null);
    if (!res?.ok) return setFailed(true);
    const lines = (await res.json()) as DisplayGrocery[];
    setAdded((a) => [...a, ...lines]);
    onSaved?.((old) => [...old, ...lines.filter((l) => !old.some((o) => o.id === l.id))]);
    setText("");
  };

  const clear = async () => {
    onTouch();
    setCleared(true);
    const res = await fetch("/display/groceries/clear", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" }).catch(() => null);
    if (!res?.ok) {
      setCleared(false);
      setFailed(true);
      return;
    }
    onSaved?.((lines) => lines.filter((x) => !x.done_at));
  };

  const row = (g: DisplayGrocery) => {
    const on = done(g);
    return (
      <button key={g.id} type="button" aria-pressed={on} onClick={() => void tick(g)} className="flex min-h-11 w-full items-center gap-3 text-left">
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border-2 text-[16px]" style={{ borderColor: on ? "#2f6b3a" : theme.line, background: on ? "#2f6b3a" : "transparent", color: "#fff" }} aria-hidden>
          {on ? "✓" : ""}
        </span>
        <span className={`text-[17px] min-[1100px]:text-[18px] ${on ? "line-through" : ""}`} style={{ color: on ? theme.muted : theme.ink }}>
          {g.text}
        </span>
      </button>
    );
  };

  return (
    <section data-tour="shopping" className="rounded-2xl border p-4" style={{ background: theme.panel, borderColor: theme.line }}>
      <div className="mb-1 flex items-baseline justify-between gap-2">
        <h2 className="text-[20px] font-bold min-[1100px]:text-[22px]" style={SERIF}>Shopping list</h2>
        {checked.length > 0 && (
          <button type="button" onClick={() => void clear()} className="min-h-11 text-[14px] font-semibold underline" style={{ color: theme.muted }}>
            Clear checked
          </button>
        )}
      </div>
      {items.length === 0 && <p className="mb-1 text-[15px]" style={{ color: theme.muted }}>Nothing yet. Add a line, or text Oma.</p>}
      {open.map(row)}
      {checked.map(row)}
      <form
        className="mt-2 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void add();
        }}
      >
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={200}
          placeholder="Milk, eggs"
          aria-label="Add to the shopping list"
          className="h-11 min-w-0 flex-1 rounded-xl border px-3 text-[16px]"
          style={{ borderColor: theme.line, background: theme.bg, color: theme.ink }}
        />
        <button type="submit" disabled={!text.trim()} className="h-11 rounded-xl px-4 text-[16px] font-semibold text-white disabled:opacity-40" style={{ background: "#2f6b3a" }}>
          Add
        </button>
      </form>
      {failed && <p className="mt-2 text-[14px] text-[#b3261e]">That didn&apos;t save. Try again.</p>}
    </section>
  );
}
