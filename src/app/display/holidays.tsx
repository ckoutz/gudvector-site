"use client";

import { useSyncExternalStore } from "react";
import { YEARLY_STICKER, type YearlyKind, type YearlyMark } from "@/lib/yearly";
import { StickerArt } from "./stickers";
import { demoName } from "@/lib/demo";
import { isPilot } from "@/lib/pilot-flag";

// This iPad's choice; holidays show unless turned off.
const KEY = "oma.showHolidays";

function subscribe(changed: () => void) {
  window.addEventListener("storage", changed);
  window.addEventListener("oma-setting", changed);
  return () => {
    window.removeEventListener("storage", changed);
    window.removeEventListener("oma-setting", changed);
  };
}

export function useShowHolidays() {
  return useSyncExternalStore(subscribe, () => localStorage.getItem(KEY) !== "off", () => true);
}

// A small gold label, unlike any person's event colour.
export function HolidayTag({ name, night, small = false, wrap = false }: { name: string; night: boolean; small?: boolean; wrap?: boolean }) {
  return (
    <span
      className={`inline-block max-w-full font-semibold leading-tight ${wrap ? "rounded-md" : "truncate rounded-full"} ${small ? `${wrap ? "px-1 portrait:px-0.5" : "px-1.5"} py-px text-[11px]` : "px-2 py-0.5 text-[13px]"}`}
      style={{ background: night ? "rgba(232,199,102,0.18)" : "#f7e7b8", color: night ? "#e8c766" : "#7a5200" }}
    >
      {name}
    </span>
  );
}

export function HolidaySettings({ box, h2 }: { box: string; h2: string }) {
  const on = useShowHolidays();
  const set = (v: boolean) => {
    localStorage.setItem(KEY, v ? "on" : "off");
    window.dispatchEvent(new Event("oma-setting"));
  };
  const pill = (active: boolean) =>
    `min-h-11 rounded-xl border px-4 text-[16px] font-semibold ${active ? "border-[#2f6b3a] bg-[#2f6b3a] text-white" : "border-[#e7e1d4] bg-white text-[#24211c]"}`;
  return (
    <section className={box}>
      <h2 className={h2}>Holidays</h2>
      <p className="text-[16px] text-[#6b665c]">US holidays plus Valentine&apos;s, St. Patrick&apos;s, Easter, Mother&apos;s and Father&apos;s Day, Halloween, Christmas Eve and New Year&apos;s Eve, as small gold labels on this screen only. They&apos;re never added to anyone&apos;s Google Calendar.</p>
      <div className="mt-3 flex items-center gap-3">
        <span className="flex-1 text-[17px]">Show holidays</span>
        <button type="button" aria-pressed={!on} onClick={() => set(false)} className={pill(!on)}>Off</button>
        <button type="button" aria-pressed={on} onClick={() => set(true)} className={pill(on)}>On</button>
      </div>
    </section>
  );
}

const YEARLY_KEY = "oma.showYearly";

export function useShowYearly() {
  return useSyncExternalStore(subscribe, () => localStorage.getItem(YEARLY_KEY) !== "off", () => true);
}

// A small rose label like the holidays' gold one, never a person's colour.
// Its marker is a sticker: the cake (birthday) or heart (anniversary) unless changed.
export function YearlyTag({ name, kind, sticker, night, small = false, wrap = false }: { name: string; kind: YearlyKind; sticker?: string; night: boolean; small?: boolean; wrap?: boolean }) {
  return (
    <span
      className={`inline-block max-w-full font-semibold leading-tight ${wrap ? "rounded-md" : "truncate rounded-full"} ${small ? `${wrap ? "px-1 portrait:px-0.5" : "px-1.5"} py-px text-[11px]` : "px-2 py-0.5 text-[13px]"}`}
      style={{ background: night ? "rgba(240,150,172,0.18)" : "#fbe1e7", color: night ? "#f3a6b8" : "#8a2440" }}
    >
      <span aria-hidden="true" className="mr-1 inline-block h-[1.2em] w-[1.2em] align-[-0.25em]"><StickerArt kind={sticker || YEARLY_STICKER[kind]} /></span>{name}
    </span>
  );
}

export function YearlyTags({ marks, night, small, wrap }: { marks: YearlyMark[]; night: boolean; small?: boolean; wrap?: boolean }) {
  return (
    <>
      {marks.map((m) => (
        <div key={m.id} className="shrink-0 leading-none">
          <YearlyTag name={m.label} kind={m.kind} sticker={m.sticker} night={night} small={small} wrap={wrap} />
        </div>
      ))}
    </>
  );
}

export function YearlySettings({ box, h2 }: { box: string; h2: string }) {
  const on = useShowYearly();
  const set = (v: boolean) => {
    localStorage.setItem(YEARLY_KEY, v ? "on" : "off");
    window.dispatchEvent(new Event("oma-setting"));
  };
  const pill = (active: boolean) =>
    `min-h-11 rounded-xl border px-4 text-[16px] font-semibold ${active ? "border-[#2f6b3a] bg-[#2f6b3a] text-white" : "border-[#e7e1d4] bg-white text-[#24211c]"}`;
  return (
    <section className={box}>
      <h2 className={h2}>Birthdays and anniversaries</h2>
      <p className="text-[16px] text-[#6b665c]">{demoName(`The ones you text to Oma, as small rose labels on their day with a sticker (a cake or a heart, which you can change by opening the day), with the age or the year count when the year is known. Surprises never show here. Turning this off only hides the labels: they stay on ${isPilot ? "the calendar" : "Google"}, and the reminders a week and a day before still go ${isPilot ? "out" : "to Cam"}.`)}</p>
      <div className="mt-3 flex items-center gap-3">
        <span className="flex-1 text-[17px]">Show birthdays and anniversaries</span>
        <button type="button" aria-pressed={!on} onClick={() => set(false)} className={pill(!on)}>Off</button>
        <button type="button" aria-pressed={on} onClick={() => set(true)} className={pill(on)}>On</button>
      </div>
    </section>
  );
}
