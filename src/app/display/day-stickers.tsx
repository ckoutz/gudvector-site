"use client";

import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import type { DayLook, DaySticker, MySticker } from "@/lib/household";
import { YEARLY_STICKER, type YearlyMark } from "@/lib/yearly";
import { CloseX } from "./close-x";
import type { Theme } from "./counter";
import { ALL, categoryOf, MINE, OURS_PAGE, OursTabs, ShowMore, StickerArt, stickerName, stickerTray } from "./stickers";
import { BOX_NUDGE, measureBox, measureZone, placeBox, placeIn, PLUS, SMALLEST, USUAL_SIZE, type Box, type Zone } from "./sticker-zone";

// Stickers on calendar days, one a day: a fixed small slot (Month: by the date;
// Week: in the day's header), never over event text; bigger in the Day view's
// sticker zone (sticker-zone.ts). Kept by Oma, never in Google.
export const DAY_MAX = 1;
const LOOK: DayLook = { turn: 0, size: USUAL_SIZE };
export const lookOf = (s: DaySticker, day: string): DayLook =>
  s.looks?.[day] ?? s.every_look ?? LOOK;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const FULL = "This day has its sticker. Take it down first.";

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

function nameOf(kind: string, mine: MySticker[]): string {
  if (kind.startsWith(MINE)) return (mine.find((s) => mineKind(s) === kind)?.title ?? "sticker").replace(/\s+sticker$/i, "").toLowerCase();
  return stickerName(kind) === "Sticker" ? kind : stickerName(kind).toLowerCase();
}

type Picking = { mark: YearlyMark | null };

type Drag = { id: string; mode: "turn" | "size" | "move"; cx: number; cy: number; a0: number; x0: number; y0: number; from: DayLook; now: DayLook; moved: boolean };

// On an opened day: its stickers in the sticker zone (tap one to move, turn, size or
// take it down, with Yes), a small + in the corner while the day has room, and a
// birthday's or anniversary's own sticker to change.
// `view` month or week: the one sticker of a Week or Month day box, pinned to
// its corner (turn it, size it within the box's biggest, or take it down). A
// repeating one's turn or size asks: just this day, or all its days.
export function DayStickers({ day, today, list, marks, mine, theme, onTouch, onAdded, onGone, onSkipped, onYearly, onLook, view }: {
  view?: "month" | "week";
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
  onLook: (id: string, day: string, look: Partial<DayLook>, every: boolean) => void;
}) {
  const on = stickersOn(list, day);
  const [picking, setPicking] = useState<Picking | null>(null);
  const [tray, setTray] = useState<"now" | "more" | "mine">("now");
  const [oursShown, setOursShown] = useState(OURS_PAGE);
  const [ourTab, setOurTab] = useState(ALL);
  const [every, setEvery] = useState<Repeat>("once");
  const [taking, setTaking] = useState<DaySticker | null>(null);
  // Taking a repeating one down: every time (true) or just this day.
  const [whole, setWhole] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // The sticker tapped to move, turn, size or take down, and a change under way.
  const [picked, setPicked] = useState<string | null>(null);
  const [live, setLive] = useState<{ id: string; look: DayLook } | null>(null);
  // A repeating sticker moved, turned or resized: just this day, or all its days?
  const [asking, setAsking] = useState<{ s: DaySticker; look: DayLook; mode: Drag["mode"] } | null>(null);
  const drag = useRef<Drag | null>(null);
  const justMoved = useRef(false);
  const layer = useRef<HTMLDivElement>(null);
  const [zone, setZone] = useState<Zone | null>(null);
  const [boxed, setBoxed] = useState<Box | null>(null);
  useLayoutEffect(() => {
    const box = layer.current?.offsetParent as HTMLElement | null;
    if (!box) return;
    const measure = () => (view ? setBoxed(measureBox(box, view)) : setZone(measureZone(box)));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(box);
    for (const el of box.querySelectorAll("[data-zone-card], [data-zone-names], [data-zone-names] > *, [data-zone-grid]")) ro.observe(el);
    return () => ro.disconnect();
  }, [view]);
  useEffect(() => {
    if (!picked) return;
    const away = (e: PointerEvent) => {
      if (!layer.current?.contains(e.target as Node)) setPicked(null);
    };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [picked]);

  // The day's sticker in the zone: in the +'s corner unless it was moved.
  const spots = boxed
    ? on.map((s) => {
        const look = live?.id === s.id ? live.look : lookOf(s, day);
        return { s, look, at: placeBox(boxed, look) };
      })
    : zone
      ? on.map((s) => {
          const look = live?.id === s.id ? live.look : lookOf(s, day);
          return { s, look, at: placeIn(zone, look) };
        })
      : [];
  const scale = (boxed ?? zone)?.scale ?? 1;

  const grab = (s: DaySticker, mode: Drag["mode"]) => (e: ReactPointerEvent<HTMLElement>) => {
    e.stopPropagation();
    onTouch();
    const r = (mode === "move" ? e.currentTarget : (e.currentTarget.parentElement as HTMLElement)).getBoundingClientRect();
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    // A change still saving is the one showing, so the next one keeps it.
    let from = live?.id === s.id ? live.look : lookOf(s, day);
    const spot = spots.find((p) => p.s.id === s.id);
    if (mode === "move" && zone && spot && (from.x == null || from.y == null)) {
      // Moving from its usual spot: start from where it shows.
      const roomX = zone.width - spot.at.box, roomY = zone.height - spot.at.box;
      from = { ...from, x: roomX > 0 ? (spot.at.left - zone.left) / roomX : 0, y: roomY > 0 ? (spot.at.top - zone.top) / roomY : 0 };
    }
    drag.current = { id: s.id, mode, cx, cy, a0: Math.atan2(e.clientY - cy, e.clientX - cx), x0: e.clientX, y0: e.clientY, from, now: from, moved: false };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const move = (e: ReactPointerEvent<HTMLElement>) => {
    const d = drag.current;
    const at = d && spots.find((p) => p.s.id === d.id)?.at;
    if (!d || !at) return;
    e.stopPropagation();
    const dx = (e.clientX - d.x0) / scale, dy = (e.clientY - d.y0) / scale;
    if (!d.moved && Math.hypot(dx, dy) < 6) return;
    d.moved = true;
    const now = { ...d.from };
    if (d.mode === "turn") {
      const turn = Math.round(d.from.turn + ((Math.atan2(e.clientY - d.cy, e.clientX - d.cx) - d.a0) * 180) / Math.PI);
      now.turn = ((((turn + 180) % 360) + 360) % 360) - 180;
    } else if (d.mode === "size") {
      now.size = Math.round(Math.min(1, Math.max(SMALLEST, d.from.size + (dx + dy) / 2 / at.fit)) * 100) / 100;
    } else if (zone) {
      // Kept inside the zone: x and y run 0-1 across the room left.
      const roomX = zone.width - at.box, roomY = zone.height - at.box;
      const clamp = (v: number) => Math.round(Math.min(1, Math.max(0, v)) * 1000) / 1000;
      now.x = roomX > 0 ? clamp((d.from.x ?? 0) + dx / roomX) : 0;
      now.y = roomY > 0 ? clamp((d.from.y ?? 0) + dy / roomY) : 0;
    } else {
      // Month and Week: a nudge from the corner, a share of the box's biggest.
      const clamp = (v: number) => Math.round(Math.min(BOX_NUDGE, Math.max(-BOX_NUDGE, v)) * 1000) / 1000;
      now.nx = clamp((d.from.nx ?? 0) + dx / at.fit);
      now.ny = clamp((d.from.ny ?? 0) + dy / at.fit);
    }
    d.now = now;
    setLive({ id: d.id, look: now });
  };
  const drop = async (e: ReactPointerEvent<HTMLElement>) => {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    e.stopPropagation();
    if (!d.moved) return setLive(null);
    // Skips the click that ends a move (one lifted off the sticker sends none).
    if (d.mode === "move") {
      justMoved.current = true;
      setTimeout(() => (justMoved.current = false), 0);
    }
    const s = on.find((k) => k.id === d.id);
    if (s && repeatOf(s) !== "once") return setAsking({ s, look: d.now, mode: d.mode });
    await saveLook(d.id, d.now, false, d.mode);
  };
  const saveLook = async (id: string, look: DayLook, every: boolean, mode: Drag["mode"]) => {
    setAsking(null);
    // On all its days only what changed goes: a move its spot (this view's kind), else turn and size.
    const sent: Partial<DayLook> = !every
      ? look
      : mode !== "move"
        ? { turn: look.turn, size: look.size }
        : view
          ? { nx: look.nx, ny: look.ny }
          : { x: look.x, y: look.y };
    const res = await fetch(`/display/day-stickers/${encodeURIComponent(id)}/look`, {
      method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ day, ...sent, every }), cache: "no-store",
    }).catch(() => null);
    if (res?.ok) onLook(id, day, sent, every);
    else setNote("Couldn’t save how it sits, try again.");
    setLive(null);
  };
  const handle = (s: DaySticker, mode: Drag["mode"]) => ({
    onPointerDown: grab(s, mode),
    onPointerMove: move,
    onPointerUp: drop,
    onPointerCancel: () => ((drag.current = null), setLive(null)),
  });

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

  // A tab that has lost its last sticker is hidden, so it falls back to All.
  const tab = ourTab !== ALL && mine.some((s) => categoryOf(s) === ourTab) ? ourTab : ALL;
  const inTab = tab === ALL ? mine : mine.filter((s) => categoryOf(s) === tab);
  const kinds = tray === "mine" ? inTab.slice(0, oursShown).map(mineKind) : stickerTray(today)[tray];
  return (
    <div className={view ? "contents" : "flex min-w-0 flex-1 flex-wrap items-center gap-2"}>
      {/* Day: on top, inside the sticker zone only. Week and Month: behind the words. */}
      <div ref={layer} className={`pointer-events-none absolute inset-0 ${!view ? "z-[5]" : picked ? "z-[30]" : "z-[1]"}`}>
        {spots.map(({ s, look, at }) => {
          const name = nameOf(s.kind, mine);
          const chosen = picked === s.id;
          // On a small sticker the handles sit off its corners, leaving it to drag.
          const off = at.box < 80 ? -40 : -12;
          // The ✕ sits out on the top-right corner, half outside, never over the middle.
          const xOff = at.box < 80 ? -40 : -22;
          // Month and Week: handles kept from reaching over the calendar's top and right edges.
          const room = view ? (at as ReturnType<typeof placeBox>) : null;
          const keepTop = (o: number) => (room ? Math.max(o, -room.roomUp - at.top) : o);
          const keepRight = (o: number) => (room && boxed ? Math.max(o, at.left + at.box - boxed.width - room.roomRight) : o);
          // Where the calendar's edge would push it in over the middle, the ✕ goes fully out on
          // the right (past ⤡); at the right edge, out on the left of ⟳, or in the top row on
          // the bottom-left corner, below ⟳.
          const xRight = off - 48;
          const topFree = keepTop(xOff) === xOff;
          const xAt =
            topFree && keepRight(xOff) === xOff
              ? { right: xOff, top: xOff }
              : keepRight(xRight) === xRight
                ? { right: xRight, top: keepTop(xOff) }
                : topFree
                  ? { left: off - 48, top: xOff }
                  : { left: xOff, top: Math.max(at.box - xOff - 44, keepTop(off) + 48) };
          return (
            <div
              key={s.id}
              className={`${view ? "pointer-events-none" : "pointer-events-auto"} absolute`}
              style={{ left: at.left, top: at.top, width: at.box, height: at.box, touchAction: chosen ? "none" : undefined }}
              {...(chosen && !view ? handle(s, "move") : {})}
            >
              <button
                type="button"
                onClick={() => {
                  if (justMoved.current) return void (justMoved.current = false);
                  onTouch();
                  setNote(null);
                  setPicked(chosen ? null : s.id);
                }}
                aria-label={`The ${name} sticker; tap to move, turn, size or take it down`}
                aria-pressed={chosen}
                className="pointer-events-auto absolute rounded-lg"
                style={{ left: (at.box - at.px) / 2, top: (at.box - at.px) / 2, width: at.px, height: at.px, transform: `rotate(${look.turn}deg)`, outline: chosen ? "2px dashed #2f6b3a" : undefined, outlineOffset: 3, touchAction: chosen ? "none" : undefined }}
                {...(chosen && view ? handle(s, "move") : {})}
              >
                <StickerArt kind={s.kind} />
              </button>
              {chosen && (
                <>
                  <span
                    role="button"
                    aria-label="Turn the sticker"
                    className="pointer-events-auto absolute z-50 flex h-11 w-11 items-center justify-center rounded-full border-2 bg-white text-[20px] shadow-lg"
                    style={{ left: off, top: keepTop(off), borderColor: "#2f6b3a", color: "#2f6b3a", touchAction: "none" }}
                    {...handle(s, "turn")}
                  >
                    ⟳
                  </span>
                  <span
                    role="button"
                    aria-label="Make the sticker bigger or smaller"
                    className="pointer-events-auto absolute z-50 flex h-11 w-11 items-center justify-center rounded-full border-2 bg-white text-[18px] shadow-lg"
                    style={{ right: off, bottom: off, borderColor: "#2f6b3a", color: "#2f6b3a", touchAction: "none" }}
                    {...handle(s, "size")}
                  >
                    ⤡
                  </span>
                  <button
                    type="button"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={() => (onTouch(), setNote(null), setWhole(false), setPicked(null), setTaking(s))}
                    aria-label="Take down sticker"
                    className="pointer-events-auto absolute z-50 flex h-11 w-11 items-center justify-center"
                    style={xAt}
                  >
                    <span aria-hidden className="flex h-7 w-7 items-center justify-center rounded-full border-2 border-white text-[16px] font-bold leading-none text-white shadow-lg" style={{ background: "#d0342c" }}>
                      ✕
                    </span>
                  </button>
                </>
              )}
            </div>
          );
        })}
        {zone && !view && on.length < DAY_MAX && (
          <button
            type="button"
            onClick={() => open(null)}
            aria-label="Add a sticker to this day"
            className="pointer-events-auto absolute flex items-center justify-center text-[28px] font-light leading-none"
            style={{ left: zone.plus.left, top: zone.plus.top, width: PLUS, height: PLUS, color: theme.muted }}
          >
            +
          </button>
        )}
      </div>
      {marks.map((m) => (
        <button key={m.id} type="button" onClick={() => open(m)} className="flex min-h-11 items-center gap-1.5 rounded-full border px-3 text-[14px] font-semibold" style={{ borderColor: theme.line, background: theme.panel }}>
          <span className="block h-6 w-6" aria-hidden><StickerArt kind={m.sticker} /></span>
          Change {m.kind === "birthday" ? "birthday" : m.kind === "anniversary" ? "anniversary" : "its"} sticker
        </button>
      ))}
      {note && !picking && !taking && <span role="status" className={view ? "absolute left-1 top-full z-[3] rounded bg-white px-1 text-[12px]" : "text-[14px]"} style={{ color: "#8a3b12" }}>{note}</span>}

      {picking && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center" style={{ background: "#0005" }} onClick={(e) => e.target === e.currentTarget && setPicking(null)}>
          <div className="relative m-3 w-full max-w-[760px] rounded-2xl p-4 shadow-xl" style={{ background: theme.panel, color: theme.ink }}>
            <CloseX onClose={() => setPicking(null)} label="Close stickers" className="absolute right-3 top-3" style={{ background: theme.panel, borderColor: theme.line, color: theme.ink }} />
            <p className="pr-14 text-[18px] font-semibold">{picking.mark ? `A sticker for ${picking.mark.label}` : `A sticker for ${dayLabel(day)}`}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {(["now", "more", "mine"] as const).map((t) => (
                <button key={t} type="button" aria-pressed={tray === t} onClick={() => setTray(t)} className="min-h-11 rounded-full border px-4 text-[15px] font-semibold" style={pill(tray === t)}>
                  {t === "now" ? stickerTray(today).season : t === "more" ? "More" : "Ours"}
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
            {tray === "mine" && <OursTabs mine={mine} at={tab} onAt={(t) => { setOurTab(t); setOursShown(OURS_PAGE); }} pill={pill} />}
            <p className="mt-2 text-[14px]" style={{ color: note ? "#8a3b12" : theme.muted }}>
              {note ?? (tray === "mine" && mine.length === 0 ? "Stickers you text to Oma are kept in Ours." : picking.mark ? "Tap one to use it on the label." : every === "month" ? `Tap one to put it on the ${ordinal(Number(day.slice(8, 10)))} of every month from ${dayLabel(day)}${Number(day.slice(8, 10)) >= 29 ? " (the last day in shorter months)" : ""}. A day holds one.` : `Tap one to put it on ${dayLabel(day)}${every === "year" ? " every year" : ""}. A day holds one.`)}
            </p>
            <div className="mt-3 grid max-h-[min(420px,calc(100dvh-260px))] grid-cols-6 gap-2 overflow-y-auto overscroll-contain min-[1100px]:grid-cols-8">
              {kinds.map((kind) => (
                <button key={kind} type="button" disabled={busy} aria-label={`The ${nameOf(kind, mine)}`} className="aspect-square rounded-xl border p-2" style={{ borderColor: theme.line }} onClick={() => choose(kind)}>
                  <StickerArt kind={kind} thumb={tray === "mine"} />
                </button>
              ))}
              {tray === "mine" && inTab.length > oursShown && <ShowMore onMore={() => setOursShown((n) => n + OURS_PAGE)} />}
            </div>
          </div>
        </div>
      )}

      {asking && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center" style={{ background: "#0006" }}>
          <div className="relative m-3 max-w-[420px] rounded-2xl p-5 pt-14 text-center shadow-xl" style={{ background: theme.panel, color: theme.ink }}>
            <CloseX onClose={() => (setAsking(null), setLive(null))} label="Leave it as it was" className="absolute right-3 top-3" style={{ background: theme.panel, borderColor: theme.line, color: theme.ink }} />
            <span className="mx-auto mb-2 block h-14 w-14" aria-hidden style={{ transform: `rotate(${asking.look.turn}deg)` }}><StickerArt kind={asking.s.kind} /></span>
            <p className="text-[18px] font-semibold">Change the {nameOf(asking.s.kind, mine)} sticker on just {dayLabel(day)}, or every {repeatOf(asking.s) === "month" ? "month" : "year"}?</p>
            <p className="mt-2 text-[14px]" style={{ color: theme.muted }}>{asking.mode === "move" ? "Where it sits. Its size and turn stay as they are." : "Its size and turn. Where it sits stays as it is."}</p>
            <div className="mt-4 flex justify-center gap-3">
              <button type="button" onClick={() => (onTouch(), saveLook(asking.s.id, asking.look, false, asking.mode))} className="min-h-11 rounded-xl border px-5 text-[16px] font-semibold" style={{ borderColor: theme.line }}>Just this day</button>
              <button type="button" onClick={() => (onTouch(), saveLook(asking.s.id, asking.look, true, asking.mode))} className="min-h-11 rounded-xl px-5 text-[16px] font-semibold text-white" style={{ background: "#2f6b3a" }}>
                {repeatOf(asking.s) === "month" ? "Every month" : "Every year"}
              </button>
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
