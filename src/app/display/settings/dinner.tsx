"use client";

import { useEffect, useState } from "react";
import type { DinnerPerson, DinnerSetup, DisplayMember } from "@/lib/household";

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const input = "min-h-11 w-full rounded-lg border border-[#d8d1c2] bg-white px-3 text-[16px]";

// The one-time dinner setup: food notes for each person who votes, who cooks each weekday,
// and staples that never go on the shopping list. Only people with notes get dinner votes.
export function DinnerSettings({ box, h2, members }: { box: string; h2: string; members: DisplayMember[] }) {
  const [setup, setSetup] = useState<DinnerSetup | null>(null);
  const [state, setState] = useState<"loading" | "off" | "ready" | "saving" | "saved" | "failed">("loading");
  // Only the people changed here are sent, so newer notes saved elsewhere aren't overwritten.
  const [touched, setTouched] = useState<string[]>([]);
  useEffect(() => {
    let live = true;
    fetch("/display/dinner/setup", { cache: "no-store" })
      .then(async (res) => {
        if (!live) return;
        if (!res.ok) return setState("off");
        setSetup((await res.json()) as DinnerSetup);
        setState("ready");
      })
      .catch(() => live && setState("off"));
    return () => {
      live = false;
    };
  }, []);
  if (state === "loading" || state === "off" || !setup) return null;
  const person = (id: string): DinnerPerson | undefined => setup.people.find((p) => p.member_id === id);
  const edit = (id: string, change: Partial<DinnerPerson>) => {
    const base = person(id) ?? { member_id: id, diet: "", dislikes: "", favourites: "", minutes: 45 };
    setSetup({ ...setup, people: [...setup.people.filter((p) => p.member_id !== id), { ...base, ...change }] });
    setTouched((t) => (t.includes(id) ? t : [...t, id]));
    setState("ready");
  };
  const save = async () => {
    setState("saving");
    try {
      const res = await fetch("/display/dinner/setup", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...setup, people: setup.people.filter((p) => touched.includes(p.member_id)) }), cache: "no-store" });
      if (!res.ok) return setState("failed");
      setSetup((await res.json()) as DinnerSetup);
      setTouched([]);
      setState("saved");
    } catch {
      setState("failed");
    }
  };
  return (
    <section className={box}>
      <h2 className={h2}>Dinner ideas</h2>
      <p className="mb-3 text-[15px] text-[#6b665c]">At 3:30 PM Oma offers three ideas. Everyone with food notes here gets a vote.</p>
      {members.map((m) => {
        const p = person(m.id);
        return (
          <fieldset key={m.id} className="mb-4 rounded-xl border border-[#e7e1d4] p-3">
            <legend className="px-1 text-[17px] font-semibold">{m.name}</legend>
            {!p ? (
              <button type="button" className="min-h-11 rounded-xl border border-[#d8d1c2] px-4 text-[16px]" onClick={() => edit(m.id, {})}>Add food notes</button>
            ) : (
              <div className="flex flex-col gap-2 text-[15px]">
                <label>Diet rules<input className={input} value={p.diet} maxLength={500} placeholder="e.g. no pork, vegetarian on Fridays" onChange={(e) => edit(m.id, { diet: e.target.value })} /></label>
                <label>Dislikes<input className={input} value={p.dislikes} maxLength={500} placeholder="e.g. mushrooms, olives" onChange={(e) => edit(m.id, { dislikes: e.target.value })} /></label>
                <label>Favourites<input className={input} value={p.favourites} maxLength={2000} placeholder="e.g. tacos, salmon bowls, chili" onChange={(e) => edit(m.id, { favourites: e.target.value })} /></label>
                <label>Usual cooking time (minutes)<input className={input} type="number" min={10} max={240} value={p.minutes || ""} onChange={(e) => edit(m.id, { minutes: Number(e.target.value) || 0 })} onBlur={() => {
                  if (!(p.minutes >= 10 && p.minutes <= 240)) edit(m.id, { minutes: Math.max(10, Math.min(240, p.minutes || 45)) });
                }} /></label>
              </div>
            )}
          </fieldset>
        );
      })}
      <h3 className="mb-2 text-[17px] font-semibold">Who usually cooks</h3>
      <div className="mb-4 grid grid-cols-2 gap-2 text-[15px]">
        {DAYS.map((day, i) => (
          <label key={day} className="flex items-center justify-between gap-2">
            {day}
            <select className="min-h-11 rounded-lg border border-[#d8d1c2] bg-white px-3 text-[16px]" value={setup.cooks[String(i)] ?? ""} onChange={(e) => {
              const cooks = { ...setup.cooks };
              if (e.target.value) cooks[String(i)] = e.target.value;
              else delete cooks[String(i)];
              setSetup({ ...setup, cooks });
              setState("ready");
            }}>
              <option value="">Not set</option>
              {members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
          </label>
        ))}
      </div>
      <label className="text-[15px]">Always on hand (never added to the shopping list)
        <input className={input} defaultValue={setup.staples.join(", ")} placeholder="e.g. salt, olive oil, rice" onChange={(e) => {
          setSetup({ ...setup, staples: e.target.value.split(",").map((s) => s.trim()).filter(Boolean) });
          setState("ready");
        }} />
      </label>
      <div className="mt-4 flex items-center gap-3">
        <button type="button" disabled={state === "saving"} className="min-h-11 rounded-xl bg-[#2f6b3a] px-5 text-[16px] font-semibold text-white disabled:opacity-50" onClick={save}>Save dinner setup</button>
        {state === "saved" && <span className="text-[15px]">Saved.</span>}
        {state === "failed" && <span className="text-[15px]">That didn&apos;t save. Try again.</span>}
      </div>
    </section>
  );
}
