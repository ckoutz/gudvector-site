"use client";

import { CloseX } from "./close-x";
import { useEffect, useState, type CSSProperties, useRef } from "react";
import type { AddedEvent, DisplayData } from "@/lib/household";
import { idleCloseMs, KEPT_NOTE, onAsk, onOutsideTap } from "./draft";

// What opens the form: the Add button or a tap in a Day column (day, person,
// time), or Edit on an event's card (the event, on its own calendar).
export type Ask = { day: string; who: string | null; time?: string; n: number; edit?: EditOf };
export type EditOf = { id: string; ref: string; member_id: string; title: string; allDay: boolean; end: string; location: string; notes: string };
export type Edited = { id: string; title: string; day: string; time: string | null; minutes: number; location: string; notes: string };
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

// "+ Add": a big form for an event (name, day, start and end or all day, whose
// calendar) or a to-do (name, whose), a confirm step, then a short "Added" note.
// Nothing is saved until Save. Untouched for a minute, an empty form closes;
// anything typed stays until Save, Cancel or the ✕ (see ./draft).
// Opened (ask) by the Add button or a tap in a Day view column, for that day,
// person and time.

export function AddEvent({ data, today, theme, onUse, ask, onTodo, onEdited, onChanged }: { onChanged: () => void;  data: DisplayData | null; today: string; theme: Theme; onUse: () => void; ask: Ask | null; onTodo: (memberId: string, text: string, dueOn?: string | null) => Promise<boolean>; onEdited?: (e: Edited) => void }) {
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<"event" | "todo">("event");
  const [poke, setPoke] = useState(0);
  const [dated, setDated] = useState(false);
  const [location, setLocation] = useState("");
  const [notes, setNotes] = useState("");
  const [editing, setEditing] = useState<EditOf | null>(null);
  const [title, setTitle] = useState("");
  const [day, setDay] = useState(today);
  const [allDay, setAllDay] = useState(false);
  const [time, setTime] = useState("09:00");
  const [end, setEnd] = useState("10:00");
  const [who, setWho] = useState<string | null>(null);
  const [step, setStep] = useState<"form" | "confirm" | "saving">("form");
  const [error, setError] = useState<string | null>(null);
  const [added, setAdded] = useState<AddedEvent | null>(null);
  const draft = { title, location, notes, editing: editing !== null };
  // Notes on the wall screen go away by themselves.
  useEffect(() => {
    if (!added) return;
    const t = setTimeout(() => setAdded(null), 10_000);
    return () => clearTimeout(t);
  }, [added]);
  useEffect(() => {
    if (!error || open) return;
    const t = setTimeout(() => setError(null), 10_000);
    return () => clearTimeout(t);
  }, [error, open]);
  // Stray touches on a wall screen: an untouched form closes, nothing saved.
  const idleMs = idleCloseMs(draft);
  useEffect(() => {
    if (!open || step === "saving") return;
    const t = setTimeout(() => {
      setOpen(false);
      setKind("event");
      setTitle("");
      setStep("form");
      setError(null);
    }, idleMs);
    return () => clearTimeout(t);
  }, [open, step, poke, idleMs]);
  // A tap anywhere outside an empty form closes it; a typed one stays.
  const panel = useRef<HTMLDivElement>(null);
  const outside = onOutsideTap(draft);
  useEffect(() => {
    if (!open || step === "saving" || outside === "keep") return;
    // Only a tap: a swipe across the calendar keeps the draft.
    let down: { x: number; y: number } | null = null;
    const press = (e: PointerEvent) => {
      down = panel.current?.contains(e.target as Node) ? null : { x: e.clientX, y: e.clientY };
    };
    const lift = (e: PointerEvent) => {
      if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 10) setOpen(false);
      down = null;
    };
    document.addEventListener("pointerdown", press, true);
    document.addEventListener("pointerup", lift, true);
    return () => {
      document.removeEventListener("pointerdown", press, true);
      document.removeEventListener("pointerup", lift, true);
    };
  }, [open, step, outside]);
  const [seen, setSeen] = useState(0);
  // A tap on the calendar behind a typed form keeps what was typed.
  if (ask && ask.n !== seen && step !== "saving" && onAsk(open, draft) === "keep") {
    setSeen(ask.n);
    setError((e) => e ?? KEPT_NOTE);
  } else if (ask && ask.n !== seen && step !== "saving") {
    setSeen(ask.n);
    setKind("event");
    setDated(false);
    setTitle(ask.edit?.title ?? "");
    setDay(ask.day);
    setAllDay(ask.edit?.allDay ?? false);
    setTime(ask.time ?? "09:00");
    setEnd(ask.edit?.end ?? later(ask.time ?? "09:00", 60));
    setLocation(ask.edit?.location ?? "");
    setNotes(ask.edit?.notes ?? "");
    setEditing(ask.edit ?? null);
    setWho(ask.who);
    setStep("form");
    setError(null);
    setOpen(true);
  }
  if (!data) return null;
  const todo = kind === "todo";
  const family = data.members.find((m) => m.is_group);
  // An event only goes to a person with their own calendar; anyone else's is the Family's.
  const people = data.members.filter((m) => !m.is_group && (todo ? m.does_chores !== false : m.own_calendar !== false));
  const person = who ? data.members.find((p) => p.id === who && !p.is_group) ?? null : null;
  const calendar = !person
    ? "the Family calendar"
    : person.own_calendar === false
      ? `the Family calendar (${person.name}'s isn't connected yet)`
      : `${person.name}'s calendar`;
  // An end at or before the start is the next day (a late-night event).
  const minutes = (asMinutes(end) - asMinutes(time) + 24 * 60 - 1) % (24 * 60) + 1;
  const overnight = asMinutes(end) <= asMinutes(time);
  const reset = () => {
    setKind("event");
    setDated(false);
    setLocation("");
    setNotes("");
    setEditing(null);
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
    if (todo) {
      const owner = who ?? family?.id;
      if (owner && (await onTodo(owner, title.trim(), dated && day ? day : null))) {
        setAdded({ id: "", title: title.trim(), calendar: `${person ? `${person.name}'s` : "the Family"} to-dos`, undo_until: "" } as AddedEvent);
        onChanged();
        setOpen(false);
        reset();
      } else {
        setError("Couldn't add it, try again.");
        setStep("confirm");
      }
      return;
    }
    const fields = { title: title.trim(), day, time: allDay ? null : time, minutes: allDay ? 60 : minutes, location: location.trim(), notes: notes.trim() };
    if (editing) {
      try {
        const res = await fetch("/display/events/edit", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...fields, member_id: editing.member_id, ref: editing.ref }),
          cache: "no-store",
        });
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        if (!res.ok) {
          setError(body.error ?? "Couldn't save it, try again.");
          setStep("confirm");
          return;
        }
        onEdited?.({ id: editing.id, ...fields });
        onChanged();
        setAdded({ id: "", title: fields.title, calendar: "", undo_until: "", when: "" } as AddedEvent);
        setOpen(false);
        reset();
      } catch {
        setError("Couldn't reach the calendar, so nothing was saved. Try Save again.");
        setStep("confirm");
      }
      return;
    }
    try {
      const res = await fetch("/display/events", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...fields, member_id: person && person.own_calendar !== false ? person.id : null }),
        cache: "no-store",
      });
      const body = (await res.json().catch(() => ({}))) as AddedEvent & { error?: string };
      if (!res.ok) {
        setError(body.error ?? "Couldn't add it, try again.");
        setStep("confirm");
        return;
      }
      setAdded(body);
      onChanged();
      setOpen(false);
      reset();
    } catch {
      setError("Couldn't reach the calendar, so nothing was saved. Try Save again.");
      setStep("confirm");
    }
  };
  const pill = (on: boolean): CSSProperties => (on ? { background: theme.ink, color: theme.panel, borderColor: theme.ink } : { borderColor: theme.line });
  const field: CSSProperties = { background: theme.night ? "#00000033" : "#ffffff", borderColor: theme.line, color: theme.ink };
  const box: CSSProperties = { background: theme.panel, borderColor: theme.line, color: theme.ink };
  return (
    <div className="relative">
      {added && (
        <div role="status" className="fixed bottom-4 right-4 z-40 flex w-[min(232px,40vw)] flex-col items-stretch gap-2 rounded-2xl border p-3 shadow-xl" style={box}>
          <span className="text-[15px]">{added.calendar ? <>Added &quot;{added.title}&quot; to {added.calendar}.</> : <>Saved &quot;{added.title}&quot;.</>}</span>
        </div>
      )}
      {!added && error && !open && (
        <div role="status" className="fixed bottom-4 right-4 z-40 w-[min(232px,40vw)] rounded-2xl border p-3 text-[15px]" style={box}>{error}</div>
      )}
      {open && (
        <div
          ref={panel}
          data-noswipe
          data-draft
          className="absolute right-0 top-full z-40 mt-2 max-h-[calc(100dvh-160px)] w-[min(600px,90vw,100%)] overflow-y-auto rounded-2xl border p-4 shadow-2xl"
          style={box}
          onPointerDown={() => (onUse(), setPoke((n) => n + 1))}
          onKeyDown={() => setPoke((n) => n + 1)}
        >
          <CloseX onClose={() => setOpen(false)} label="Close without saving" className="sticky top-0 z-20 float-right ml-2" style={{ background: box.background, borderColor: box.borderColor, color: box.color }} />
          {step === "form" ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!todo && !allDay && minutes < 5) return setError("Make it at least 5 minutes long.");
                setError(null);
                if (title.trim() && ((todo && !dated) || day)) setStep("confirm");
              }}
            >
              {editing ? (
                <p className="mb-3 text-[17px] font-semibold">Edit on {calendar}</p>
              ) : (
              <div className="mb-3 flex gap-2">
                <button type="button" onClick={() => { setKind("event"); if (who && data.members.find((m) => m.id === who)?.own_calendar === false) setWho(null); }} className="rounded-full border-2 px-4 py-2 text-[17px] font-semibold" style={pill(!todo)}>Event</button>
                <button type="button" onClick={() => { setKind("todo"); if (who && data.members.find((m) => m.id === who)?.does_chores === false) setWho(null); }} className="rounded-full border-2 px-4 py-2 text-[17px] font-semibold" style={pill(todo)}>To-do</button>
              </div>
              )}
              <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} required placeholder={todo ? "What needs doing?" : "What is it?"} className="w-full rounded-xl border p-3 text-[22px]" style={field} />
              {todo && (
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <button type="button" onClick={() => setDated(false)} className="rounded-full border-2 px-4 py-2.5 text-[17px] font-semibold" style={pill(!dated)}>No due day</button>
                <button type="button" onClick={() => setDated(true)} className="rounded-full border-2 px-4 py-2.5 text-[17px] font-semibold" style={pill(dated)}>Due</button>
                {dated && <input type="date" aria-label="Due" value={day} min={today} onChange={(e) => setDay(e.target.value)} required className="rounded-xl border p-3 text-[18px]" style={field} />}
              </div>
              )}
              {!todo && (
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <input type="date" value={day} min={editing ? undefined : today} onChange={(e) => setDay(e.target.value)} required className="rounded-xl border p-3 text-[18px]" style={field} />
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
              )}
              {!todo && (
                <div className="mt-3 flex flex-col gap-2">
                  <input value={location} onChange={(e) => setLocation(e.target.value)} maxLength={1024} placeholder="Location (address)" aria-label="Location" className="w-full rounded-xl border p-3 text-[18px]" style={field} />
                  <textarea value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={8000} rows={2} placeholder="Notes" aria-label="Notes" className="w-full rounded-xl border p-3 text-[18px]" style={field} />
                </div>
              )}
              {!editing && (
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" onClick={() => setWho(null)} className="rounded-full border-2 px-5 py-2.5 text-[17px] font-semibold" style={pill(!people.some((p) => p.id === who))}>Family</button>
                {people.map((p) => (
                  <button key={p.id} type="button" onClick={() => setWho(p.id)} className="rounded-full border-2 px-5 py-2.5 text-[17px] font-semibold" style={pill(who === p.id)}>{p.name}</button>
                ))}
              </div>
              )}
              {error && <p className="mt-3 text-[15px] font-semibold" style={{ color: theme.night ? "#f3b48c" : "#8a3b12" }}>{error}</p>}
              <div className="mt-4 flex justify-end gap-2">
                <button type="button" onClick={() => setOpen(false)} className="mr-auto px-2 py-3 text-[17px] underline underline-offset-4" style={{ color: theme.ink }}>Cancel</button>
                <button type="submit" className="rounded-full px-6 py-3 text-[17px] font-semibold text-white" style={{ background: "#2f6b3a" }}>Next</button>
              </div>
            </form>
          ) : (
            <div>
              <p className="text-[20px] leading-snug">
                {todo
                  ? <>Add the to-do &quot;{title.trim()}&quot; for {person ? person.name : "Family"}{dated && day ? `, due ${sayDay(day)}` : ""}?</>
                  : <>{editing ? "Save changes to" : "Add"} &quot;{title.trim()}&quot; {editing ? "on" : "to"} {calendar}, {sayDay(day)}{allDay ? ", all day" : `, ${sayTime(time)} to ${sayTime(end)}${overnight ? " the next day" : ""}`}?</>}
              </p>
              {error && <p className="mt-2 text-[15px] font-semibold" style={{ color: theme.night ? "#f3b48c" : "#8a3b12" }}>{error}</p>}
              <div className="mt-4 flex justify-end gap-2">
                <button type="button" disabled={step === "saving"} onClick={() => setOpen(false)} className="mr-auto px-2 py-3 text-[17px] underline underline-offset-4" style={{ color: theme.ink }}>Cancel</button>
                <button type="button" disabled={step === "saving"} onClick={() => setStep("form")} className="rounded-full border px-5 py-3 text-[17px]" style={{ borderColor: theme.line }}>Back</button>
                <button type="button" disabled={step === "saving"} onClick={save} className="rounded-full px-6 py-3 text-[17px] font-semibold text-white" style={{ background: "#2f6b3a" }}>
                  {step === "saving" ? "Saving…" : "Save"}
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
