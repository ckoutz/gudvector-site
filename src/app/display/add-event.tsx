"use client";

import { useEffect, useState, type CSSProperties } from "react";
import type { AddedEvent, DisplayData } from "@/lib/household";
import type { Theme } from "./counter";

const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function sayDay(day: string) {
  const d = new Date(`${day}T12:00:00Z`);
  return `${DOW[d.getUTCDay()]} ${MON[d.getUTCMonth()]} ${d.getUTCDate()}`;
}

function sayTime(hhmm: string) {
  const h = Number(hhmm.slice(0, 2));
  const m = hhmm.slice(3, 5);
  return `${h % 12 || 12}:${m} ${h < 12 ? "AM" : "PM"}`;
}

const asMinutes = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

function later(hhmm: string, minutes: number) {
  const t = (asMinutes(hhmm) + minutes) % (24 * 60);
  return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
}

// "+ Event": a big form (name, day, start and end or all day, whose calendar), a
// confirm step, then Undo for 5 minutes. The screen can only add events.
export function AddEvent({ data, today, theme, onUse }: { data: DisplayData | null; today: string; theme: Theme; onUse: () => void }) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [day, setDay] = useState(today);
  const [allDay, setAllDay] = useState(false);
  const [time, setTime] = useState("09:00");
  const [end, setEnd] = useState("10:00");
  const [who, setWho] = useState<string | null>(null);
  const [step, setStep] = useState<"form" | "confirm" | "saving">("form");
  const [error, setError] = useState<string | null>(null);
  const [added, setAdded] = useState<AddedEvent | null>(null);
  const [left, setLeft] = useState(0);
  useEffect(() => {
    if (!added) return;
    const tickDown = () => {
      const s = Math.max(0, Math.round((Date.parse(added.undo_until) - Date.now()) / 1000));
      setLeft(s);
      if (s === 0) setAdded(null);
    };
    tickDown();
    const t = setInterval(tickDown, 1000);
    return () => clearInterval(t);
  }, [added]);
  if (!data) return null;
  const people = data.members.filter((m) => !m.is_group);
  const person = who ? people.find((p) => p.id === who) : null;
  const calendar = !person
    ? "the Family calendar"
    : person.own_calendar === false
      ? `the Family calendar (${person.name}'s isn't connected yet)`
      : `${person.name}'s calendar`;
  // An end at or before the start is the next day (a late-night event).
  const minutes = (asMinutes(end) - asMinutes(time) + 24 * 60 - 1) % (24 * 60) + 1;
  const overnight = asMinutes(end) <= asMinutes(time);
  const reset = () => {
    setTitle("");
    setDay(today);
    setAllDay(false);
    setTime("09:00");
    setEnd("10:00");
    setWho(null);
    setStep("form");
    setError(null);
  };
  const save = async () => {
    setStep("saving");
    setError(null);
    try {
      const res = await fetch("/display/events", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: title.trim(), day, time: allDay ? null : time, minutes: allDay ? 60 : minutes, member_id: who }),
        cache: "no-store",
      });
      const body = (await res.json().catch(() => ({}))) as AddedEvent & { error?: string };
      if (!res.ok) {
        setError(body.error ?? "Couldn't add it, try again.");
        setStep("confirm");
        return;
      }
      setAdded(body);
      setOpen(false);
      reset();
    } catch {
      setError("Couldn't reach the calendar, try again.");
      setStep("confirm");
    }
  };
  const undo = async () => {
    if (!added) return;
    const res = await fetch(`/display/events/${encodeURIComponent(added.id)}/undo`, { method: "POST", cache: "no-store" }).catch(() => null);
    setAdded(null);
    if (!res || res.status !== 204) setError("Too late to undo; remove it in Google Calendar.");
  };
  const pill = (on: boolean): CSSProperties => (on ? { background: theme.ink, color: theme.panel, borderColor: theme.ink } : { borderColor: theme.line });
  const field: CSSProperties = { background: theme.night ? "#00000033" : "#ffffff", borderColor: theme.line, color: theme.ink };
  const box: CSSProperties = { background: theme.panel, borderColor: theme.line, color: theme.ink };
  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => {
          if (step === "saving") return;
          onUse();
          setOpen((o) => !o);
          setStep("form");
          setError(null);
          if (day < today) setDay(today);
        }}
        className="flex min-h-11 items-center"
      >
        <span className="rounded-xl border px-3 py-1 text-[14px] min-[1100px]:text-[15px]" style={box}>
          <span className="mr-0.5 text-[12px]" aria-hidden>+</span> Event
        </span>
      </button>
      {added && (
        <div role="status" className="absolute right-0 top-full z-40 mt-2 flex w-[min(520px,85vw)] items-center gap-3 rounded-2xl border p-3 shadow-xl" style={box}>
          <span className="flex-1 text-[16px]">Added &quot;{added.title}&quot; to {added.calendar}.</span>
          <button type="button" onClick={undo} className="rounded-full px-4 py-2 text-[16px] font-semibold text-white" style={{ background: "#9b2c2c" }}>
            Undo ({Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")})
          </button>
        </div>
      )}
      {!added && error && !open && (
        <div role="status" className="absolute right-0 top-full z-40 mt-2 rounded-2xl border p-3 text-[15px]" style={box}>{error}</div>
      )}
      {open && (
        <div className="absolute right-0 top-full z-40 mt-2 w-[min(600px,90vw)] rounded-2xl border p-4 shadow-2xl" style={box} onPointerDown={onUse}>
          {step === "form" ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!allDay && minutes < 5) return setError("Make it at least 5 minutes long.");
                setError(null);
                if (title.trim() && day) setStep("confirm");
              }}
            >
              <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} required placeholder="What is it?" className="w-full rounded-xl border p-3 text-[22px]" style={field} />
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <input type="date" value={day} min={today} onChange={(e) => setDay(e.target.value)} required className="rounded-xl border p-3 text-[18px]" style={field} />
                <button type="button" onClick={() => setAllDay(false)} className="rounded-full border-2 px-4 py-2.5 text-[17px] font-semibold" style={pill(!allDay)}>At a time</button>
                <button type="button" onClick={() => setAllDay(true)} className="rounded-full border-2 px-4 py-2.5 text-[17px] font-semibold" style={pill(allDay)}>All day</button>
                {!allDay && (
                  <>
                    <input
                      type="time"
                      aria-label="Starts"
                      value={time}
                      step={300}
                      onChange={(e) => {
                        const next = e.target.value;
                        if (!/^\d{2}:\d{2}/.test(next)) return setTime(next);
                        setEnd(later(next, /^\d{2}:\d{2}/.test(end) ? minutes : 60));
                        setTime(next);
                      }}
                      required
                      className="rounded-xl border p-3 text-[18px]"
                      style={field}
                    />
                    <span className="text-[17px]">to</span>
                    <input type="time" aria-label="Ends" value={end} step={300} onChange={(e) => setEnd(e.target.value)} required className="rounded-xl border p-3 text-[18px]" style={field} />
                  </>
                )}
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" onClick={() => setWho(null)} className="rounded-full border-2 px-5 py-2.5 text-[17px] font-semibold" style={pill(who === null)}>Family</button>
                {people.map((p) => (
                  <button key={p.id} type="button" onClick={() => setWho(p.id)} className="rounded-full border-2 px-5 py-2.5 text-[17px] font-semibold" style={pill(who === p.id)}>{p.name}</button>
                ))}
              </div>
              {error && <p className="mt-3 text-[15px] font-semibold" style={{ color: theme.night ? "#f3b48c" : "#8a3b12" }}>{error}</p>}
              <div className="mt-4 flex justify-end gap-2">
                <button type="button" onClick={() => setOpen(false)} className="rounded-full border px-5 py-3 text-[17px]" style={{ borderColor: theme.line }}>Cancel</button>
                <button type="submit" className="rounded-full px-6 py-3 text-[17px] font-semibold text-white" style={{ background: "#2f6b3a" }}>Next</button>
              </div>
            </form>
          ) : (
            <div>
              <p className="text-[20px] leading-snug">
                Add &quot;{title.trim()}&quot; to {calendar}, {sayDay(day)}{allDay ? ", all day" : `, ${sayTime(time)} to ${sayTime(end)}${overnight ? " the next day" : ""}`}?
              </p>
              {error && <p className="mt-2 text-[15px] font-semibold" style={{ color: theme.night ? "#f3b48c" : "#8a3b12" }}>{error}</p>}
              <div className="mt-4 flex justify-end gap-2">
                <button type="button" disabled={step === "saving"} onClick={() => setStep("form")} className="rounded-full border px-5 py-3 text-[17px]" style={{ borderColor: theme.line }}>Back</button>
                <button type="button" disabled={step === "saving"} onClick={save} className="rounded-full px-6 py-3 text-[17px] font-semibold text-white" style={{ background: "#2f6b3a" }}>
                  {step === "saving" ? "Adding…" : "Yes, add it"}
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
