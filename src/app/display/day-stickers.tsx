"use client";

import { useState } from "react";
import type { DaySticker, MySticker } from "@/lib/household";
import { YEARLY_STICKER, type YearlyMark } from "@/lib/yearly";
import { CloseX } from "./close-x";
import type { Theme } from "./counter";
import { MINE, StickerArt, stickerName, stickerTray } from "./stickers";

// Stickers on calendar days: a fixed small slot (Month: by the date; Week: in
// the day's header), never over event text. Kept by Oma, never in Google.
export const DAY_MAX = 2;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const FULL = "This day has 2 stickers, the most a day holds. Take one down first.";

const dayLabel = (day: string) => `${MONTHS[Number(day.slice(5, 7)) - 1]} ${Number(day.slice(8, 10))}`;
const mineKind = (s: MySticker) => MINE + s.id.replace(/-/g, "");

type Repeat = "once" | "month" | "year";
const repeatOf = (s: DaySticker): Repeat => (s.repeat === "month" ? "month" : s.year === null ? "year" : "once");
const lastDay = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();
const ordinal = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th")}`;

// The stickers on a day ("2027-12-24"): that date's own, every year's, and every
// month's (on the last day in shorter months), less days taken off just once.
export function stickersOn(list: DaySticker[], day: string): DaySticker[] {
  const y = Number(day.slice(0, 4));
  const m = Number(day.slice(5, 7));
  const d = Number(day.slice(8, 10));
  return list
    .filter((s) => {
      if (s.skips?.includes(day)) return false;
      const r = repeatOf(s);
      if (r === "month") return y * 12 + m >= (s.year ?? 0) * 12 + s.month && Math.min(s.day, lastDay(y, m)) === d;
      return s.month === m && s.day === d && (r === "year" || s.year === y);
    })
    .slice(0, DAY_MAX);
}

export function DaySlot({ list, day, px }: { list: DaySticker[]; day: string; px: number }) {
  const on = stickersOn(list, day);
  if (!on.length) return null;
  return (
    <span className="pointer-events-none flex shrink-0 gap-0.5" aria-hidden>
      {on.map((s) => (
        <span key={s.id} className="block" style={{ width: px, height: px }}>
          <StickerArt kind={s.kind} />
        </span>
      ))}
    </span>
  );
}

function nameOf(kind: string, mine: MySticker[]): string {
  if (kind.startsWith(MINE)) return (mine.find((s) => mineKind(s) === kind)?.title ?? "sticker").replace(/\s+sticker$/i, "").toLowerCase();
  return stickerName(kind) === "Sticker" ? kind : stickerName(kind).toLowerCase();
}

type Picking = { mark: YearlyMark | null };

// On an opened day: its stickers (tap one to take it down, with Yes), Add sticker,
// and a birthday's or anniversary's own sticker to change.
export function DayStickers({ day, today, list, marks, mine, theme, onTouch, onAdded, onGone, onSkipped, onYearly }: {
  day: string;
  today: string;
  list: DaySticker[];
  marks: YearlyMark[];
  mine: MySticker[];
  theme: Theme;
  onTouch: () => void;
  onAdded: (s: DaySticker) => void;
  onGone: (id: string) => void;
  onSkipped: (id: string, day: string) => void;
  onYearly: (id: string, kind: string | null) => void;
}) {
  const on = stickersOn(list, day);
  const [picking, setPicking] = useState<Picking | null>(null);
  const [tray, setTray] = useState<"now" | "more" | "mine">("now");
  const [every, setEvery] = useState<Repeat>("once");
  const [taking, setTaking] = useState<DaySticker | null>(null);
  // Taking a repeating one down: every time (true) or just this day.
  const [whole, setWhole] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const pill = (active: boolean) => ({ borderColor: theme.line, background: active ? "#2f6b3a" : theme.panel, color: active ? "#fff" : theme.ink });

  const open = (mark: YearlyMark | null) => {
    onTouch();
    setNote(null);
    if (!mark && on.length >= DAY_MAX) return setNote(FULL);
    setEvery("once");
    setTray("now");
    setPicking({ mark });
  };

  const choose = async (kind: string | null) => {
    if (!picking || busy) return;
    onTouch();
    setBusy(true);
    try {
      if (picking.mark) {
        const res = await fetch(`/display/yearly/${encodeURIComponent(picking.mark.id)}/sticker`, {
          method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind }), cache: "no-store",
        }).catch(() => null);
        if (!res?.ok) return setNote("Couldn’t change it, try again.");
        onYearly(picking.mark.id, kind);
      } else {
        const res = await fetch("/display/day-stickers", {
          method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ day, kind, every_year: every === "year", every_month: every === "month" }), cache: "no-store",
        }).catch(() => null);
        const body = (await res?.json().catch(() => ({}))) as Partial<DaySticker> & { error?: string };
        if (res?.status === 422) return setNote(body.error ?? FULL);
        if (!res?.ok || !body.id) return setNote("Couldn’t put it on, try again.");
        onAdded(body as DaySticker);
      }
      setNote(null);
      setPicking(null);
    } finally {
      setBusy(false);
    }
  };

  const takeDown = async () => {
    if (!taking || busy) return;
    onTouch();
    setBusy(true);
    const once = repeatOf(taking) !== "once" && !whole;
    const just = once ? `?only=${day}` : "";
    const res = await fetch(`/display/day-stickers/${encodeURIComponent(taking.id)}${just}`, { method: "DELETE", cache: "no-store" }).catch(() => null);
    setBusy(false);
    if (!res?.ok) return setNote("Couldn’t take it down, try again.");
    if (once) onSkipped(taking.id, day);
    else onGone(taking.id);
    setNote(null);
    setTaking(null);
  };

  const kinds = tray === "mine" ? mine.map(mineKind) : stickerTray(today)[tray];
  return (
    <div className="flex flex-wrap items-center gap-2">
      {on.map((s) => (
        <button key={s.id} type="button" onClick={() => (onTouch(), setNote(null), setWhole(false), setTaking(s))} aria-label={`The ${nameOf(s.kind, mine)} sticker; tap to take it down`} className="h-11 w-11 rounded-xl p-1">
          <StickerArt kind={s.kind} />
        </button>
      ))}
      {marks.map((m) => (
        <button key={m.id} type="button" onClick={() => open(m)} className="flex min-h-11 items-center gap-1.5 rounded-full border px-3 text-[14px] font-semibold" style={{ borderColor: theme.line, background: theme.panel }}>
          <span className="block h-6 w-6" aria-hidden><StickerArt kind={m.sticker} /></span>
          Change {m.kind === "birthday" ? "birthday" : m.kind === "anniversary" ? "anniversary" : "its"} sticker
        </button>
      ))}
      <button type="button" onClick={() => open(null)} className="min-h-11 rounded-full border px-4 text-[15px] font-semibold" style={{ borderColor: theme.line, background: theme.panel }}>
        + Add sticker
      </button>
      {note && !picking && !taking && <span role="status" className="text-[14px]" style={{ color: "#8a3b12" }}>{note}</span>}

      {picking && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center" style={{ background: "#0005" }} onClick={(e) => e.target === e.currentTarget && setPicking(null)}>
          <div className="relative m-3 w-full max-w-[760px] rounded-2xl p-4 shadow-xl" style={{ background: theme.panel, color: theme.ink }}>
            <CloseX onClose={() => setPicking(null)} label="Close stickers" className="absolute right-3 top-3" style={{ background: theme.panel, borderColor: theme.line, color: theme.ink }} />
            <p className="pr-14 text-[18px] font-semibold">{picking.mark ? `A sticker for ${picking.mark.label}` : `A sticker for ${dayLabel(day)}`}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {(["now", "more", "mine"] as const).map((t) => (
                <button key={t} type="button" aria-pressed={tray === t} onClick={() => setTray(t)} className="min-h-11 rounded-full border px-4 text-[15px] font-semibold" style={pill(tray === t)}>
                  {t === "now" ? stickerTray(today).season : t === "more" ? "More" : "Mine"}
                </button>
              ))}
              <span className="flex-1" />
              {picking.mark ? (
                <button type="button" onClick={() => choose(null)} className="flex min-h-11 items-center gap-1.5 rounded-full border px-4 text-[15px] font-semibold" style={pill(false)}>
                  <span className="block h-6 w-6" aria-hidden><StickerArt kind={YEARLY_STICKER[picking.mark.kind]} /></span>
                  Use the {picking.mark.kind === "birthday" ? "cake" : picking.mark.kind === "anniversary" ? "heart" : "star"}
                </button>
              ) : (
                <>
                  {(["once", "month", "year"] as const).map((r) => (
                    <button key={r} type="button" aria-pressed={every === r} onClick={() => setEvery(r)} className="min-h-11 rounded-full border px-4 text-[15px] font-semibold" style={pill(every === r)}>
                      {r === "once" ? "Just this day" : r === "month" ? "Every month" : "Every year"}
                    </button>
                  ))}
                </>
              )}
            </div>
            <p className="mt-2 text-[14px]" style={{ color: note ? "#8a3b12" : theme.muted }}>
              {note ?? (tray === "mine" && mine.length === 0 ? "Stickers you text to Oma are kept in Mine." : picking.mark ? "Tap one to use it on the label." : every === "month" ? `Tap one to put it on the ${ordinal(Number(day.slice(8, 10)))} of every month from ${dayLabel(day)}${Number(day.slice(8, 10)) >= 29 ? " (the last day in shorter months)" : ""}. A day holds two.` : `Tap one to put it on ${dayLabel(day)}${every === "year" ? " every year" : ""}. A day holds two.`)}
            </p>
            <div className="mt-3 grid max-h-[min(420px,calc(100dvh-260px))] grid-cols-6 gap-2 overflow-y-auto overscroll-contain min-[1100px]:grid-cols-8">
              {kinds.map((kind) => (
                <button key={kind} type="button" disabled={busy} aria-label={`The ${nameOf(kind, mine)}`} className="aspect-square rounded-xl border p-2" style={{ borderColor: theme.line }} onClick={() => choose(kind)}>
                  <StickerArt kind={kind} />
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {taking && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center" style={{ background: "#0006" }}>
          <div className="relative m-3 max-w-[420px] rounded-2xl p-5 pt-14 text-center shadow-xl" style={{ background: theme.panel, color: theme.ink }}>
            <CloseX onClose={() => setTaking(null)} label="Keep it on" className="absolute right-3 top-3" style={{ background: theme.panel, borderColor: theme.line, color: theme.ink }} />
            <span className="mx-auto mb-2 block h-14 w-14" aria-hidden><StickerArt kind={taking.kind} /></span>
            <p className="text-[18px] font-semibold">Take the {nameOf(taking.kind, mine)} sticker off {dayLabel(day)}?</p>
            {repeatOf(taking) !== "once" && (
              <div className="mt-3 flex justify-center gap-2">
                {[false, true].map((w) => (
                  <button key={String(w)} type="button" aria-pressed={whole === w} onClick={() => (onTouch(), setWhole(w))} className="min-h-11 rounded-full border px-4 text-[15px] font-semibold" style={pill(whole === w)}>
                    {w ? (repeatOf(taking) === "month" ? "Every month" : "Every year") : "Just this day"}
                  </button>
                ))}
              </div>
            )}
            <p className="mt-2 text-[14px]" style={{ color: note ? "#8a3b12" : theme.muted }}>
              {note ??
                (repeatOf(taking) === "once"
                  ? "It stays in Stickers to put on again."
                  : whole
                    ? `It comes off every ${repeatOf(taking) === "month" ? "month" : "year"}.`
                    : `It comes off ${dayLabel(day)} only and stays on the other ${repeatOf(taking) === "month" ? "months" : "years"}.`)}
            </p>
            <div className="mt-4 flex justify-center gap-3">
              <button type="button" onClick={() => setTaking(null)} className="min-h-11 rounded-xl border px-5 text-[16px] font-semibold" style={{ borderColor: theme.line }}>Keep it</button>
              <button type="button" disabled={busy} onClick={takeDown} className="min-h-11 rounded-xl px-5 text-[16px] font-semibold text-white" style={{ background: "#8a3b12" }}>Yes</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
