"use client";

import { notePinboardOpen } from "./pinboard-speed";
import { tint } from "./event-kinds";
import { KitchenTimers } from "./timers";
import { memo, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent, type PointerEvent, type ReactNode } from "react";
import { Groceries } from "./groceries";
import { CloseX } from "./close-x";
import { FitWords } from "./fit-words";
import { OmaVoice } from "./voice";
import { FlightButton, FlightPanel, useFlight } from "./flight";
import { useFlightSound } from "./flight-sound";
import { HolidayTag, YearlyTag, YearlyTags, useShowHolidays, useShowYearly } from "./holidays";
import { type Yearly, type YearlyMark, yearlyBetween, yearlyOn } from "@/lib/yearly";
import { holidayOn, holidaysBetween } from "@/lib/holidays";
import { MonthPicker } from "./month-picker";
import { DayStickers, stickersOn } from "./day-stickers";
import { type CardAction, type DayLook, type DaySticker, type MySticker, type DisplayCard, type DisplayChore, type DisplayData, type DisplayDinner, type DisplayEvent, type DisplayHouseRow, type DisplayMember, type DisplayRoutine, type DisplayWeather, type WeatherIcon } from "@/lib/household";
import { AddEvent, type Ask, type Edited } from "./add-event";
import type { ScreenValues } from "@/lib/screen";
import { isSample } from "./sample-tag";
import { EventCard } from "./event-card";
import { Board, liveChores, type StickyEdit, type Ticks } from "./board";
import { displayHref, dom, dow, FALLBACK_TZ, local, markScriptRuns, range, shift, SIDE_DAYS, sideRange, type InitialDisplay, type View } from "./shared";
import { restore, useOwnScreen, usePairFromLink } from "./link-screen";
import { shade, statusFill, tagOf, tagsOf } from "./status";
import { useScreenFit } from "./screen-fit";
import { demoName } from "@/lib/demo";
import { PILOT_STEPS, Tour } from "./tour";
import { USUAL_SIZE } from "./sticker-zone";

const SERIF: CSSProperties = { fontFamily: 'Georgia, "Times New Roman", serif' };
// Changes made by text (after YES) show within this; changes made on this screen show at once.
const REFRESH_MS = 30_000;

// The household-wide parts (the same in every view's copy). The screen keeps
// its own newest copy of them, so a view switch never shows an older one.
const SHARED = ["pins", "chores", "cards", "layout", "timers", "groceries", "flight"] as const;
type Shared = { at: number; part: Partial<DisplayData> };
// `pending` counts saves still on their way to GVAS.
type Mine = { copy: Shared | null; pending: number };
const SHARED_STORE = "oma-board-copy";
// Kept across a reload too (cards stay out: their picture links expire).
const STORED = ["pins", "chores", "layout", "groceries"] as const;
const partOf = (d: DisplayData, keys: readonly (keyof DisplayData)[] = SHARED) => Object.fromEntries(keys.filter((k) => k in d).map((k) => [k, d[k]])) as Partial<DisplayData>;
function remember(mine: Mine, d: DisplayData, at: number, keep = true) {
  mine.copy = { at, part: partOf(d) };
  if (!keep) return;
  try {
    localStorage.setItem(SHARED_STORE, JSON.stringify({ at, part: partOf(d, STORED) }));
  } catch {}
}
// A copy asked for at `at`: its household parts give way to ours while a save
// is on its way, or when ours is newer than the request.
function fresher(mine: Mine, d: DisplayData, at: number): DisplayData {
  if (mine.copy && (mine.pending > 0 || mine.copy.at > at)) return { ...d, ...mine.copy.part };
  remember(mine, d, at);
  return d;
}
const WHO_IDLE_MS = 2 * 60_000;
const STALE_MS = 15 * 60_000;
// Fetches failing this long (two refreshes missed) shows Offline.
const OFFLINE_MS = 45_000;
const minutesOf = (hhmm: string | undefined, fallback: number) => {
  const m = /^(\d{2}):(\d{2})$/.exec(hhmm ?? "");
  return m ? Number(m[1]) * 60 + Number(m[2]) : fallback;
};
const BUILD = process.env.DISPLAY_BUILD ?? "dev";

export type Preview = { text?: ScreenValues["text"]; night?: ScreenValues["night"]; night_from?: string; night_to?: string; dim?: boolean; colors: Record<string, string>; tags: Record<string, string> };
function withPreview(d: DisplayData, p: Preview): DisplayData {
  return {
    ...d,
    screen: { ...d.screen, ...(p.text && { text: p.text }), ...(p.night && { night: p.night }), ...(p.night_from && { night_from: p.night_from }), ...(p.night_to && { night_to: p.night_to }), ...(p.dim !== undefined && { dim: p.dim }) } as ScreenValues,
    members: d.members.map((m) => (p.colors[m.id] ? { ...m, color: p.colors[m.id] } : m)),
    tags: d.tags?.map((t) => (p.tags[t.id] ? { ...t, color: p.tags[t.id] } : t)),
  };
}
const BUILT_AT = process.env.DISPLAY_BUILT_AT ?? "";
// An open Add/Edit panel (even at its confirm step) or any shown field (a sticky's to-do) means a draft a reload would lose.
const formOpen = () =>
  !!document.querySelector("[data-draft]") ||
  [...document.querySelectorAll("input:not([type=hidden]):not([type=checkbox]):not([type=radio]), textarea, select")].some((el) => el.getClientRects().length > 0);
const SAVE_NOTE_MS = 10_000;
const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

// Outer to inner ring colours (same order as the rings GVAS sends).
const RING_DAY = ["#d0612a", "#b8456b", "#6a4bc4", "#1d6b8f", "#4b5563"];
const RING_NIGHT = ["#f0a06a", "#e58aa8", "#a58cf0", "#6cc4dc", "#9ca3af"];

// Event cards by member position: background, bar/text.
const CARD_DAY = [["#d6e8f0", "#1d4f6b"], ["#f5dbe4", "#7a2445"], ["#f5e3c3", "#7a4d10"], ["#ebe6da", "#3d3a33"]];
const CARD_NIGHT = [["#17323d", "#9fd3e6"], ["#3a1b27", "#f0a9c2"], ["#3a2c14", "#f0c98a"], ["#2a2924", "#ddd7c8"]];

type LocalStickers = { base: DisplayData | null; added: DaySticker[]; gone: string[]; skipped: { id: string; day: string }[]; kinds: Record<string, string | null>; looks: { id: string; day: string; look: Partial<DayLook>; every?: boolean }[] };
const NO_LOCAL: LocalStickers = { base: null, added: [], gone: [], skipped: [], kinds: {}, looks: [] };

export type Theme = {
  night: boolean;
  bg: string;
  panel: string;
  line: string;
  ink: string;
  muted: string;
  today: string;
  rings: string[];
  cards: string[][];
};

const DAY_THEME: Theme = {
  night: false, bg: "#f8f5ee", panel: "#ffffff", line: "#e7e1d4", ink: "#24211c", muted: "#6b665c",
  today: "#fcefc0", rings: RING_DAY, cards: CARD_DAY,
};
const NIGHT_THEME: Theme = {
  night: true, bg: "#15181a", panel: "#1e2224", line: "#30363a", ink: "#ece8df", muted: "#9a978f",
  today: "#4a4220", rings: RING_NIGHT, cards: CARD_NIGHT,
};

// Set from this screen's Settings on each render (one screen per page).
let clock24 = false;

function clock(minutes: number): { time: string; ampm: string } {
  const h = Math.floor(minutes / 60) % 24;
  const m = minutes % 60;
  if (clock24) return { time: `${h}:${String(m).padStart(2, "0")}`, ampm: "" };
  return { time: `${h % 12 || 12}${m ? `:${String(m).padStart(2, "0")}` : ""}`, ampm: h < 12 ? "AM" : "PM" };
}
const timeLabel = (minutes: number) => {
  const c = clock(minutes);
  return c.ampm ? `${c.time} ${c.ampm}` : c.time;
};

const TEXT_ZOOM = { s: 0.9, m: 1, l: 1.2 };

const toC = (f: number) => Math.round(((f - 32) * 5) / 9);
function inUnits(w: DisplayWeather | null, celsius: boolean): DisplayWeather | null {
  if (!w || !celsius) return w;
  return { ...w, temp: toC(w.temp), hours: w.hours.map((h) => ({ ...h, temp: toC(h.temp) })), days: w.days.map((d) => ({ ...d, high: toC(d.high), low: toC(d.low) })) };
}

// ---- events ----------------------------------------------------------------

type Placed = DisplayEvent & { startDay: string; endDay: string; startMin: number; endMin: number };

// "Sat, Dec 5, 12:00 PM to 1:00 PM" or "Sat, Dec 5, all day" for an event's card.
function whenOf(e: Placed, tz: string) {
  const date = (d: Date) => d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: e.all_day ? "UTC" : tz });
  if (e.all_day) {
    const last = shift(e.end, -1);
    const from = new Date(`${e.start}T12:00:00Z`);
    return last > e.start ? `${date(from)} to ${date(new Date(`${last}T12:00:00Z`))}, all day` : `${date(from)}, all day`;
  }
  const time = (d: Date) => d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: tz });
  const a = new Date(e.start);
  const b = new Date(e.end);
  return `${date(a)}, ${time(a)} to ${time(b)}`;
}

function place(events: DisplayEvent[], tz: string): Placed[] {
  return events.map((e) => {
    if (e.all_day) return { ...e, startDay: e.start, endDay: e.end, startMin: 0, endMin: 0 };
    const s = local(new Date(e.start), tz);
    const f = local(new Date(e.end), tz);
    return { ...e, startDay: s.day, endDay: f.day, startMin: s.minutes, endMin: f.minutes };
  });
}

// A timed event that began on an earlier day: "to 1 AM" where it ends, else all day.
const carried = (e: Placed, day: string) =>
  e.all_day || e.startDay >= day ? null : e.endDay === day ? `to ${timeLabel(e.endMin)}` : "all day";
const startOn = (e: Placed, day: string) => (carried(e, day) ? 0 : e.startMin);

const onDay = (e: Placed, day: string) =>
  e.all_day ? e.startDay <= day && day < e.endDay : e.startDay <= day && (day < e.endDay || (e.endDay === day && (e.startDay === day || e.endMin > 0)));

// The person's own events plus the Family calendar's. Members and rings stay
// whole, so colours and ring order don't change.
function only(data: DisplayData, id: string): DisplayData {
  const groups = new Set(data.members.filter((m) => m.is_group).map((m) => m.id));
  return { ...data, events: data.events.filter((e) => e.member_id === id || groups.has(e.member_id)) };
}

// Rings are status tags, outer to inner; an event's ring is its tag's place.
function ringIndex(data: DisplayData, e: Placed): number {
  const tag = tagOf(data, e);
  return tag ? tagsOf(data).findIndex((t) => t.id === tag.id) : -1;
}

function ringName(data: DisplayData, i: number): string {
  const tag = tagsOf(data)[i];
  if (!tag) return "";
  const who = tag.member_id ? (data.members.find((m) => m.id === tag.member_id)?.name ?? "") : "Everyone";
  return `${who} ${tag.name.toLowerCase()}`;
}

// Tapping a status label opens its card (Remove lives there) instead of the day.
function ringTap(ev: MouseEvent, placed: Placed[], id: string, day: string, onRing?: (e: Placed, day: string) => void) {
  const e = onRing && placed.find((p) => p.id === id);
  if (!e) return;
  ev.preventDefault();
  ev.stopPropagation();
  onRing(e, day);
}

function ringLabel(data: DisplayData, e: Placed): string {
  const i = ringIndex(data, e);
  const trigger = tagsOf(data)[i]?.trigger.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") ?? "";
  const detail = trigger ? e.title.replace(new RegExp(`^\\s*${trigger}\\s*:?\\s*`, "i"), "").trim() : e.title;
  return detail ? `${ringName(data, i)}: ${detail}` : ringName(data, i);
}

// The statuses on one person's day, theirs and the Family calendar's.
function statusesOf(data: DisplayData, todays: Placed[], id: string, groups: Set<string>): number[] {
  const hits = todays.filter((e) => e.all_day && (e.member_id === id || groups.has(e.member_id))).map((e) => ringIndex(data, e));
  return [...new Set(hits.filter((i) => i >= 0))].sort((a, b) => a - b);
}

// A day's background with its statuses' see-through fill on top.
function filled(base: string, rings: number[], theme: Theme): string {
  const fill = statusFill(rings.map((i) => theme.rings[i]), theme.night);
  return fill ? `${fill}, ${base}` : base;
}

// ---- small pieces ----------------------------------------------------------

// The first of the month ``n`` months from ``day``'s.
function monthStep(day: string, n: number): string {
  const d = new Date(`${day.slice(0, 8)}01T12:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + n);
  return d.toISOString().slice(0, 10);
}

function Rings({ colors, theme, radius, children, style }: { colors: string[]; theme: Theme; radius: number; children: ReactNode; style?: CSSProperties }) {
  if (colors.length === 0) {
    return <div style={{ border: `1.5px solid ${theme.line}`, borderRadius: radius, height: "100%", minWidth: 0, ...style }}>{children}</div>;
  }
  return colors.reduceRight<ReactNode>(
    (inner, color, i) => (
      <div style={{ border: `${colors.length > 2 ? 2 : 2.5}px solid ${color}`, borderRadius: radius + (colors.length - 1 - i) * 3, padding: i === colors.length - 1 ? 0 : 1, height: "100%", minWidth: 0, ...(i === colors.length - 1 ? style : {}) }}>
        {inner}
      </div>
    ),
    children,
  ) as ReactNode;
}

function memberIndex(members: DisplayMember[], id: string) {
  return Math.max(0, members.findIndex((m) => m.id === id));
}

function Dots({ data, e, theme }: { data: DisplayData; e: Placed; theme: Theme }) {
  const owner = data.members.find((m) => m.id === e.member_id);
  const who = owner?.is_group ? data.members.filter((m) => !m.is_group) : owner ? [owner] : [];
  return (
    <div className="mt-1 flex gap-1">
      {who.map((m) => (
        <span key={m.id} className="h-2.5 w-2.5 rounded-full" style={{ background: theme.night ? theme.cards[memberIndex(data.members, m.id)][1] : m.color ?? theme.muted }} />
      ))}
    </div>
  );
}

function Saver({ cards, onWake }: { cards: DisplayCard[]; onWake: () => void }) {
  const [i, setI] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setI((n) => n + 1), 12_000);
    return () => clearInterval(t);
  }, []);
  const card = cards[i % cards.length];
  if (!card) return null;
  return (
    <button type="button" aria-label="Wake the screen" onClick={onWake} className="fixed inset-0 z-[80] flex items-center justify-center bg-black">
      {/* eslint-disable-next-line @next/next/no-img-element -- private display picture, not optimisable */}
      <img key={card.id} src={`/display/pictures/${encodeURIComponent(card.id)}/large`} alt="" className="max-h-full max-w-full object-contain" />
    </button>
  );
}

// ---- the screen ------------------------------------------------------------

export function Counter({ sample, initial, addFailed = false }: { sample: boolean; initial: InitialDisplay | null; addFailed?: boolean }) {
  useScreenFit();
  const [now, setNow] = useState(() => (initial ? new Date(initial.now) : new Date()));
  const [tz, setTz] = useState(initial?.tz ?? FALLBACK_TZ);
  const [view, setView] = useState<View>(initial?.view ?? "day");
  const [timerPick, setTimerPick] = useState(false);
  const [flightOpen, setFlightOpen] = useState(false);
  // Cork board full screen: header, controls and side column hidden until ✕ or another view.
  const [full, setFull] = useState(false);
  if (full && view !== "board") setFull(false);
  const [who, setWho] = useState<string | null>(initial?.who ?? null);
  const [anchor, setAnchor] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  // The Week or Month a day was opened from, for the way back.
  const [cameFrom, setCameFrom] = useState<{ view: View; anchor: string | null } | null>(null);
  const [ask, setAsk] = useState<Ask | null>(null);
  // The event tapped in Day view, shown in a card.
  const [tapped, setTapped] = useState<Placed | null>(null);
  const [tappedDay, setTappedDay] = useState<string | undefined>();
  const closeCard = useCallback(() => setTapped(null), []);
  // "Removed. Undo" after a status comes off, for about 10 seconds.
  const [removed, setRemoved] = useState<{ undo: string; failed?: boolean } | null>(null);
  useEffect(() => {
    if (!removed) return;
    const t = setTimeout(() => setRemoved(null), removed.failed ? 4_000 : 10_000);
    return () => clearTimeout(t);
  }, [removed]);
  const [raw, setData] = useState<DisplayData | null>(initial?.data ?? null);
  const [rawUpcoming, setUpcoming] = useState<DisplayData | null>(initial?.upcoming ?? null);
  const mine = useRef<Mine>({ copy: null, pending: 0 });
  const fetchedAt = useRef(new WeakMap<DisplayData, number>());
  // A change made here: the screen's copy takes it at once. Given the save
  // still under way, ours wins until a copy asked for after it lands.
  const setLocal = useCallback((f: (d: DisplayData) => DisplayData, saved?: Promise<unknown>) => {
    const m = mine.current;
    if (saved) {
      m.pending++;
      void saved.finally(() => {
        m.pending--;
        if (m.copy) m.copy.at = Math.max(m.copy.at, Date.now());
      });
    }
    setData((d) => {
      if (!d) return d;
      const next = f(d);
      remember(m, next, Date.now(), !sample);
      return next;
    });
    setUpcoming((u) => (u ? { ...u, ...partOf(f(u)) } : u));
  }, [sample]);
  // A change still saving when the page reloaded.
  useEffect(() => {
    const t = setTimeout(() => {
      try {
        const kept = JSON.parse(localStorage.getItem(SHARED_STORE) ?? "null") as Shared | null;
        if (sample || !kept || kept.at <= (initial ? Date.parse(initial.now) : Date.now()) || (mine.current.copy && mine.current.copy.at >= kept.at)) return;
        setLocal((d) => ({ ...d, ...kept.part }));
      } catch {}
    }, 0);
    return () => clearTimeout(t);
  }, [initial, sample, setLocal]);
  // Settings shows this screen in a frame and sends its unsaved choices here, to preview them.
  const [preview, setPreview] = useState<Preview | null>(null);
  useEffect(() => {
    if (window.parent === window) return;
    const on = (e: MessageEvent) => {
      if (e.origin === location.origin && e.data?.kind === "oma-preview") setPreview(e.data.values as Preview);
    };
    addEventListener("message", on);
    parent.postMessage({ kind: "oma-preview-ready" }, location.origin);
    return () => removeEventListener("message", on);
  }, []);
  const data = useMemo(() => (raw && preview ? withPreview(raw, preview) : raw), [raw, preview]);
  // This screen's Settings (absent from older GVAS: the defaults).
  const prefs = data?.screen;
  const mon = prefs?.week_start === "mon";
  const celsius = prefs?.units === "c";
  // eslint-disable-next-line react-hooks/globals -- one screen per page; read by timeLabel
  clock24 = prefs?.clock === "24";
  const upcoming = useMemo(() => (rawUpcoming && preview ? withPreview(rawUpcoming, preview) : rawUpcoming), [rawUpcoming, preview]);
  const [okAt, setOkAt] = useState<number | null>(initial?.data ? Date.parse(initial.now) : null);
  // When fetches started failing (null while they work), and whether the iPad says it has no network.
  const [failedAt, setFailedAt] = useState<number | null>(null);
  const [netDown, setNetDown] = useState(false);
  const [unlinked, setUnlinked] = useState(false);
  const [override] = useState<{ night: boolean; period: string } | null>(null);
  // A reload into Week, Month or the board still goes back to Day when idle.
  const takenDown = useRef(new Map<string, DisplayCard>());
  const [touchedAt, setTouchedAt] = useState(initial && initial.view !== (initial.data?.screen?.view ?? "day") ? 1 : 0);
  // A no-script add that failed comes back with ?note=add_failed; shown about 10 seconds.
  const [addNote, setAddNote] = useState(addFailed);
  const [nudge, setNudge] = useState(0);
  // Cross-offs shown before the data has them: pending saves, saved ones until
  // a refresh started after the save lands, and every tick in sample mode.
  const [overrides, setOverrides] = useState<Record<string, { done_at: string | null; seq: number; savedAt?: number }>>({});
  // Set to the failed tap's number; cleared a few seconds later.
  const [saveFailed, setSaveFailed] = useState(0);
  const seq = useRef(0);
  // Saves for the same chore go one after another, so the last tap is the last write.
  const saving = useRef(new Map<string, Promise<unknown>>());

  const pairing = usePairFromLink();
  const own = useOwnScreen();
  const here = local(now, tz);
  const today = here.day;
  const shown = anchor ?? today;
  const [start, end] = range(view, shown, mon);
  // The weeks or months either side of the one shown, fetched ahead so Back,
  // Next and swipes open with their rings already there.
  const near = (view === "week" ? [-7, 7].map((n) => range("week", shift(shown, n), mon)) : view === "month" ? [-1, 1].map((n) => range("month", monthStep(shown, n), mon)) : [])
    .map((r) => r.join("|"))
    .join(",");
  // The server already fetched today's Day view; skip refetching it on load.
  const seedKey = initial?.data ? `${start}|${end}|${today}` : null;
  const seeded = useRef(seedKey);

  useEffect(() => {
    const first = setTimeout(() => setNow(new Date()), 0);
    const t = setInterval(() => setNow(new Date()), 15_000);
    const p = setInterval(() => setNudge((n) => (n + 1) % 8), 120_000);
    return () => {
      clearTimeout(first);
      clearInterval(t);
      clearInterval(p);
    };
  }, []);

  useEffect(() => {
    if (!saveFailed) return;
    const t = setTimeout(() => setSaveFailed(0), SAVE_NOTE_MS);
    return () => clearTimeout(t);
  }, [saveFailed]);
  useEffect(() => {
    if (!addNote) return;
    const t = setTimeout(() => setAddNote(false), SAVE_NOTE_MS);
    return () => clearTimeout(t);
  }, [addNote]);

  // Back to everyone after 2 untouched minutes.
  useEffect(() => {
    if (!who) return;
    const t = setTimeout(() => setWho(null), WHO_IDLE_MS);
    return () => clearTimeout(t);
  }, [who, touchedAt]);

  // Back to today (or this week or month) after 2 untouched minutes away.
  useEffect(() => {
    if (!anchor) return;
    const t = setTimeout(() => {
      setAnchor(null);
      setCameFrom(null);
    }, WHO_IDLE_MS);
    return () => clearTimeout(t);
  }, [anchor, touchedAt]);

  // Keep the address in step, so a reload shows the same screen.
  useEffect(() => {
    const href = displayHref(view, who);
    if (window.location.pathname + window.location.search !== href) history.replaceState(null, "", href);
  }, [view, who]);

  // When idle (this screen's minutes): the board's photos or the cork board full
  // screen until a tap, or a calendar view.
  const photos = useMemo(() => ((upcoming ?? data)?.cards ?? []).filter((c) => c.pinned && c.has_image && (c.kind === "photo" || c.kind === "invite")), [upcoming, data]);
  const [asleep, setAsleep] = useState(false);
  const [update, setUpdate] = useState(false);
  const lastTouch = useRef(0);
  useEffect(() => {
    lastTouch.current = Date.now();
  }, [touchedAt]);
  // A new deploy: reload onto it once nobody has touched the screen for 2
  // minutes and no form, card or typing is open. Pairing is a cookie and
  // settings live on the server, so both survive the reload.
  useEffect(() => {
    if (BUILD === "dev") return;
    const check = async () => {
      try {
        const res = await fetch("/display/version", { cache: "no-store" });
        const v = res.ok ? ((await res.json()) as { build?: string; at?: string }) : null;
        // The build time too: a redeploy of the same commit is still a new version.
        if (v?.build && v.build !== "dev" && (v.build !== BUILD || (v.at && v.at !== BUILT_AT))) setUpdate(true);
      } catch {}
    };
    const t = setInterval(check, REFRESH_MS);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    if (!update || tapped || preview) return;
    const t = setInterval(() => {
      if (!formOpen() && Date.now() - lastTouch.current >= WHO_IDLE_MS) location.reload();
    }, 15_000);
    return () => clearInterval(t);
  }, [update, tapped, preview]);
  const idleBoard = prefs?.idle === "board";
  const idleView = prefs?.idle === "day" || prefs?.idle === "week" || prefs?.idle === "month" ? prefs.idle : null;
  const saverMs = !preview && prefs?.saver && (idleBoard || idleView || photos.length) ? prefs.saver_minutes * 60_000 : 0;
  const onIdleView = useRef(false);
  useEffect(() => {
    onIdleView.current = !!idleView && view === idleView && !anchor;
  }, [idleView, view, anchor]);
  useEffect(() => {
    if (!saverMs) return;
    const t = setTimeout(() => {
      setPicking(false);
      if (!idleView) return setAsleep(true);
      if (!onIdleView.current) {
        setView(idleView);
        setAnchor(null);
        setCameFrom(null);
      }
      // Stays on the idle view: the start-view reset stops until the next touch.
      setTouchedAt(0);
    }, saverMs);
    return () => clearTimeout(t);
  }, [touchedAt, saverMs, idleView]);

  // Each range's last data, so Week and Month open with their rings at once
  // (then refresh) instead of waiting on a fetch.
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const swiped = useRef(false);
  const cache = useRef(new Map<string, DisplayData>(seedKey && initial?.data ? [[seedKey, initial.data]] : []));
  // Bumped after any save on this screen: refetch what's shown and the side column now.
  const [fresh, setFresh] = useState(0);
  const refreshNow = useCallback(() => {
    cache.current.clear();
    setFresh((n) => n + 1);
  }, []);
  // Wi-Fi gone shows Offline at once; back, it fetches straight away.
  useEffect(() => {
    const down = () => setNetDown(true);
    const up = () => {
      setNetDown(false);
      refreshNow();
    };
    const first = setTimeout(() => setNetDown(!navigator.onLine), 0);
    window.addEventListener("offline", down);
    window.addEventListener("online", up);
    return () => {
      clearTimeout(first);
      window.removeEventListener("offline", down);
      window.removeEventListener("online", up);
    };
  }, [refreshNow]);
  useEffect(() => {
    let live = true;
    const key = `${start}|${end}|${today}`;
    const hit = cache.current.get(key);
    if (hit) setData(fresher(mine.current, hit, fetchedAt.current.get(hit) ?? 0));
    const load = async (from: string, to: string): Promise<DisplayData | null> => {
      const at = Date.now();
      try {
        const res = await fetch(`/display/data?start=${from}&end=${to}&today=${today}`, { cache: "no-store" });
        if (res.status === 401) {
          restore();
          try {
            localStorage.removeItem(SHARED_STORE);
          } catch {}
          setUnlinked(true);
          return null;
        }
        if (!res.ok) {
          setFailedAt((f) => f ?? Date.now());
          return null;
        }
        const body = (await res.json()) as DisplayData;
        fetchedAt.current.set(body, at);
        setTz(body.time_zone);
        setOkAt(Date.now());
        setFailedAt(null);
        return body;
      } catch {
        setFailedAt((f) => f ?? Date.now());
        return null;
      }
    };

    const prefetch = () => {
      const ahead = [...(["week", "month"] as const).map((v) => range(v, today, mon)), ...(near ? near.split(",").map((r) => r.split("|") as [string, string]) : [])];
      for (const [a, b] of ahead) {
        const k = `${a}|${b}|${today}`;
        if (!cache.current.has(k)) void load(a, b).then((d) => live && d && cache.current.set(k, d));
      }
    };
    const run = async () => {
      const started = Date.now();
      markScriptRuns();
      const [main, next] = await Promise.all([load(start, end), load(...sideRange(today))]);
      if (!live) return;
      if (main) {
        setData(fresher(mine.current, main, started));
        cache.current.set(key, main);
      }
      if (next) setUpcoming(fresher(mine.current, next, started));
      prefetch();
      if (main || next) {
        setOverrides((o) => {
          const keep = Object.entries(o).filter(([, v]) => !v.savedAt || v.savedAt > started);
          return keep.length === Object.keys(o).length ? o : Object.fromEntries(keep);
        });
      }
    };
    if (seeded.current === key) {
      seeded.current = null;
      markScriptRuns();
      prefetch();
    } else run();
    const t = setInterval(run, REFRESH_MS);
    return () => {
      live = false;
      clearInterval(t);
    };
  }, [start, end, today, mon, near, fresh]);

  const screen = data?.screen;
  const boxes = screen?.boxes ?? { chores: true, due: true, coming: true, oma: true };
  // Auto: night between the set hours (9 PM to 6 AM unless changed). Sunset: sunset
  // to sunrise at home (the set hours without a forecast).
  const sun = screen?.night === "sunset" ? data?.weather?.days.find((d) => d.day === here.day) : undefined;
  const rise = sun?.sunrise ? local(new Date(sun.sunrise), tz).minutes : minutesOf(screen?.night_to, 6 * 60);
  const set = sun?.sunset ? local(new Date(sun.sunset), tz).minutes : minutesOf(screen?.night_from, 21 * 60);
  const autoNight = screen?.night === "on" ? true : screen?.night === "off" ? false : set > rise ? here.minutes >= set || here.minutes < rise : here.minutes >= set && here.minutes < rise;
  // One period per night or day; a manual switch lasts until it ends.
  const period = autoNight ? `${here.minutes < rise ? shift(here.day, -1) : here.day}-night` : `${here.day}-day`;
  const night = override && override.period === period ? override.night : autoNight;
  const tags = useMemo(() => (data ? tagsOf(data) : []), [data]);
  const theme = useMemo(() => {
    const base = night ? NIGHT_THEME : DAY_THEME;
    return tags.length ? { ...base, rings: tags.map((t) => shade(t.color, night)) } : base;
  }, [night, tags]);

  // One person's calendar keeps the Family calendar's events and rings too.
  const focus = who && data?.members.some((m) => m.id === who && !m.is_group) ? who : null;
  const shownData = useMemo(() => (data && focus ? only(data, focus) : data), [data, focus]);
  const placed = useMemo(() => (shownData ? place(shownData.events, tz) : []), [shownData, tz]);
  // Cam's Working status covers today. The side column's data always includes
  // today, so the plane stays put while Week or Month shows another period.
  const camWorking = useMemo(() => {
    const d = upcoming ?? data;
    if (!d) return false;
    const cam = d.members.find((m) => !m.is_group && m.name.trim().toLowerCase() === demoName("Cam").toLowerCase());
    return !!cam && place(d.events, tz).some(
      (e) => e.all_day && e.member_id === cam.id && onDay(e, today) && (e.block === "working" || tagOf(d, e)?.trigger === "Working"),
    );
  }, [upcoming, data, tz, today]);
  const flightSign = (upcoming ?? data)?.flight?.callsign ?? null;
  const flight = useFlight(flightSign, flightOpen);
  useFlightSound(flight.live);
  const showHolidays = useShowHolidays();
  const showYearly = useShowYearly();
  // Each fetch sends the ones with a Google date in its own range; together they cover the views and Coming up.
  const shownYearly = data?.yearly;
  const soonYearly = upcoming?.yearly;
  // Sticker changes made on this screen show at once and last until the next fetch,
  // which then speaks for every screen.
  const [placedHere, setPlacedHere] = useState<LocalStickers>(NO_LOCAL);
  const mineNow = placedHere.base === (data ?? null) ? placedHere : NO_LOCAL;
  // What a sticker change does, the same for every view; kept between fetches so
  // the Week and Month views needn't redraw for it.
  const stickerActs = useMemo<StickerActs>(() => {
    const change = (f: (l: LocalStickers) => Partial<LocalStickers>) =>
      setPlacedHere((l) => {
        const now = l.base === (data ?? null) ? l : NO_LOCAL;
        return { ...now, ...f(now), base: data ?? null };
      });
    return {
      onTouch: () => setTouchedAt((n) => n + 1),
      onAdded: (s) => (change((l) => ({ added: [...l.added, s] })), refreshNow()),
      onGone: (id) => (change((l) => ({ gone: [...l.gone, id] })), refreshNow()),
      onSkipped: (id, day) => (change((l) => ({ skipped: [...l.skipped, { id, day }] })), refreshNow()),
      onYearly: (id, kind) => (change((l) => ({ kinds: { ...l.kinds, [id]: kind } })), refreshNow()),
      onLook: (id, day, look, every) => change((l) => ({ looks: [...l.looks, { id, day, look, every }] })),
    };
  }, [data, refreshNow]);
  const yearlyKinds = mineNow.kinds;
  const yearly = useMemo(() => {
    if (!showYearly) return [];
    const byId = new Map<string, Yearly>();
    for (const y of [...(soonYearly ?? []), ...(shownYearly ?? [])]) byId.set(y.id, y.id in yearlyKinds ? { ...y, sticker: yearlyKinds[y.id] } : y);
    return [...byId.values()];
  }, [showYearly, shownYearly, soonYearly, yearlyKinds]);
  // Stickers on days: every fetch sends them all; ones put on or taken down here show at once.
  const dayAdded = mineNow.added;
  const dayGone = mineNow.gone;
  const daySkipped = mineNow.skipped;
  const dayLooks = mineNow.looks;
  const sentDayStickers = data?.day_stickers ?? upcoming?.day_stickers;
  const dayStickers = useMemo(() => {
    const sent = sentDayStickers ?? [];
    const ids = new Set(sent.map((s) => s.id));
    return [...sent, ...dayAdded.filter((s) => !ids.has(s.id))]
      .filter((s) => !dayGone.includes(s.id))
      .map((s) => {
        const off = daySkipped.filter((k) => k.id === s.id).map((k) => k.day);
        const looked = dayLooks.filter((k) => k.id === s.id);
        if (!off.length && !looked.length) return s;
        let looks = { ...s.looks };
        let every = s.every_look;
        for (const { day, look, every: all } of looked) {
          if (all) {
            every = { turn: 0, size: USUAL_SIZE, ...every, ...look };
            looks = Object.fromEntries(Object.entries(looks).map(([d, v]) => [d, { ...v, ...look }]));
          } else looks[day] = { ...(looks[day] ?? every ?? { turn: 0, size: USUAL_SIZE }), ...look };
        }
        return { ...s, skips: [...(s.skips ?? []), ...off], looks, every_look: every };
      });
  }, [sentDayStickers, dayAdded, dayGone, daySkipped, dayLooks]);
  const planeShown = camWorking || !!flightSign;
  const weather = useMemo(() => inUnits(data?.weather ?? upcoming?.weather ?? null, celsius), [data, upcoming, celsius]);
  // Stable across clock ticks, so Week and Month don't redraw every 15 seconds.
  const onOpen = useCallback((day: string, e: MouseEvent) => {
    e.preventDefault();
    setTouchedAt((n) => n + 1);
    setCameFrom(view === "week" || view === "month" ? { view, anchor } : null);
    setView("day");
    setAnchor(day);
  }, [view, anchor]);
  const offsets = [[0, 0], [2, 1], [3, -1], [1, -3], [-1, -2], [-3, 0], [-2, 2], [0, 3]];
  const [dx, dy] = offsets[nudge];

  // How long the Pinboard takes to show, from the tap until every picture on it is
  // drawn; Settings shows the recent times.
  const boardAsked = useRef(0);
  useEffect(() => {
    if (view !== "board" || !boardAsked.current) return;
    const asked = boardAsked.current;
    boardAsked.current = 0;
    let frame = 0;
    const drawn = () => {
      const waiting = [...document.querySelectorAll<HTMLImageElement>("#cork img")].some((img) => !img.complete);
      frame = requestAnimationFrame(waiting ? drawn : () => notePinboardOpen(performance.now() - asked));
    };
    frame = requestAnimationFrame(drawn);
    return () => cancelAnimationFrame(frame);
  }, [view]);
  if (unlinked) {
    return (
      <div ref={own} className="fixed inset-0 z-[60] flex items-center justify-center p-8 text-center text-xl" style={{ background: theme.bg, color: theme.ink }}>
        <meta name="theme-color" content={theme.bg} />
        This screen&apos;s link was turned off. Make a new display link in setup and open it here.
      </div>
    );
  }

  const source = data ?? upcoming;
  const board = view === "board";
  // Full screen keeps the same Board mounted (its Undo survives); the rest is hidden, so focus cannot reach it.
  const fullBoard = full && board;
  const views: View[] = source?.pins || source?.chores ? ["day", "week", "month", "board"] : ["day", "week", "month"];
  // Offline: no network, fetches failing for OFFLINE_MS, or nothing fresh for STALE_MS.
  const offline = netDown || (failedAt !== null && now.getTime() - failedAt >= OFFLINE_MS) || !okAt || now.getTime() - okAt > STALE_MS;
  const loadedAt = okAt ? new Date(okAt).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: !clock24, timeZone: tz }) : null;
  const notes: string[] = [];
  if (sample) notes.push(board ? "Sample notes, cards and chores. Nothing here came from a real text or photo." : "Sample events. Nothing here is connected to a real calendar.");
  if (pairing === "linking") notes.push("Linking this screen to the new link…");
  if (pairing === "refused") notes.push("That new link was turned off or mistyped; still showing the old one.");
  if (pairing === "offline") notes.push("Couldn't check the new link; still showing the old one.");
  if (data?.needs_reconnect) notes.push("Google sign-in needs redoing in setup.");
  else if (data?.stale && !offline) notes.push("Calendar copy is behind; it will catch up shortly.");

  const routines: DisplayRoutine[] = (upcoming?.routines ?? data?.routines ?? []).filter((r) => r.member_id);
  const dueSoon = dueItems([...((upcoming ?? data)?.chores ?? []), ...houseRows((upcoming ?? data)?.house, today)], overrides, today, tz);
  const ticks: Ticks = Object.fromEntries(Object.entries(overrides).map(([id, v]) => [id, v.done_at]));
  const tick = async (id: string, done: boolean, kind: "chores" | "routines" = "chores") => {
    const n = ++seq.current;
    setOverrides((o) => ({ ...o, [id]: { done_at: done ? new Date().toISOString() : null, seq: n } }));
    if (sample || isSample(id)) return;
    const drop = (o: typeof overrides) => {
      if (o[id]?.seq !== n) return o;
      const rest = { ...o };
      delete rest[id];
      return rest;
    };
    const queue = saving.current;
    const job = (queue.get(id) ?? Promise.resolve())
      .catch(() => {})
      .then(() =>
        fetch(id.startsWith(HOUSE) ? `/display/house/${encodeURIComponent(id.slice(HOUSE.length))}` : `/display/${kind}/${encodeURIComponent(id)}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ done }),
          cache: "no-store",
        }),
      );
    queue.set(id, job);
    job.finally(() => {
      if (queue.get(id) === job) queue.delete(id);
    }).catch(() => {});
    try {
      const res = await job;
      if (res.ok) {
        const body = (await res.json()) as { done_at: string | null };
        setOverrides((o) => (o[id]?.seq === n ? { ...o, [id]: { done_at: body.done_at, seq: n, savedAt: Date.now() } } : o));
        return;
      }
      setOverrides(drop);
      // 401: the link was turned off; the next refresh shows the link screen.
      if (res.status !== 401) {
        setSaveFailed(n);
      }
    } catch {
      setOverrides(drop);
      setSaveFailed(n);
    }
  };

  const addTodo = async (memberId: string, text: string, dueOn: string | null = null): Promise<boolean> => {
    touch();
    let chore: DisplayChore = { id: `local-${++seq.current}`, member_id: memberId, text, done_at: null, added_here: true, due_on: dueOn };
    if (!sample) {
      try {
        const res = await fetch("/display/chores", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ member_id: memberId, text, ...(dueOn ? { due_on: dueOn } : {}) }),
          cache: "no-store",
        });
        if (!res.ok) return false;
        chore = (await res.json()) as DisplayChore;
      } catch {
        return false;
      }
    }
    setLocal((d) => ({ ...d, chores: [...(d.chores ?? []), chore] }));
    return true;
  };
  const deleteTodo = async (id: string): Promise<boolean> => {
    touch();
    if (!sample && !isSample(id)) {
      try {
        const res = await fetch(`/display/chores/${encodeURIComponent(id)}`, { method: "DELETE", cache: "no-store" });
        if (!res.ok && res.status !== 404) {
          setSaveFailed(++seq.current);
          return false;
        }
      } catch {
        setSaveFailed(++seq.current);
        return false;
      }
    }
    setLocal((d) => ({ ...d, chores: (d.chores ?? []).filter((c) => c.id !== id) }));
    return true;
  };

  // The sticky's edit mode: delete (after a Yes), rewrite and add lines.
  const editTodos = async (memberId: string, edit: StickyEdit): Promise<boolean> => {
    touch();
    let ok = true;
    const send = async (id: string, init: RequestInit, query = "") => {
      if (sample || isSample(id)) return true;
      try {
        const res = await fetch(`/display/chores/${encodeURIComponent(id)}${query}`, { ...init, cache: "no-store" });
        return res.ok || (init.method === "DELETE" && res.status === 404);
      } catch {
        return false;
      }
    };
    for (const id of edit.removed) {
      if (await send(id, { method: "DELETE" }, "?edited=true")) setLocal((d) => ({ ...d, chores: (d.chores ?? []).filter((c) => c.id !== id) }));
      else ok = false;
    }
    for (const [id, text] of edit.renamed) {
      if (await send(id, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text }) }))
        setLocal((d) => ({ ...d, chores: (d.chores ?? []).map((c) => (c.id === id ? { ...c, text } : c)) }));
      else ok = false;
    }
    for (const text of edit.added) if (!(await addTodo(memberId, text))) ok = false;
    if (!ok) setSaveFailed(++seq.current);
    return ok;
  };

  // Pin, unpin, take down or bring back a picture card; null means it worked.
  const cardAction = async (id: string, action: CardAction): Promise<string | null> => {
    setTouchedAt(Date.now());
    if (isSample(id)) return "This is a demo item. Remove demo events in Settings takes it off.";
    try {
      const res = await fetch(`/display/pictures/${encodeURIComponent(id)}/${action}`, { method: "POST", cache: "no-store" });
      const body = (await res.json().catch(() => ({}))) as Partial<DisplayCard> & { error?: string };
      if (!res.ok) return body.error ?? "Couldn't save, try again.";
      setLocal((d) => {
        const cards = d.cards ?? [];
        const old = cards.find((c) => c.id === id) ?? takenDown.current.get(id);
        if (action === "delete") {
          if (old) takenDown.current.set(id, old);
          return { ...d, cards: cards.filter((c) => c.id !== id) };
        }
        const next = { ...old, ...body } as DisplayCard;
        return { ...d, cards: old && cards.some((c) => c.id === id) ? cards.map((c) => (c.id === id ? next : c)) : [next, ...cards] };
      });
      return null;
    } catch {
      return "Couldn't save, try again.";
    }
  };

  const touch = () => setTouchedAt((n) => n + 1);


  const step = (n: number) => {
    touch();
    const unit = view === "day" ? n : view === "week" ? n * 7 : 0;
    setAnchor(view === "month" ? monthStep(shown, n) : shift(shown, unit));
  };

  const people = data ? data.members.filter((m) => !m.is_group) : [];
  // Links work without JS; with JS they switch in place.
  const go = (v: View, w: string | null) => ({
    href: displayHref(v, w),
    onClick: (e: MouseEvent) => {
      e.preventDefault();
      touch();
      if (v !== view) {
        if (v === "board") boardAsked.current = performance.now();
        setView(v);
        setAnchor(null);
        setCameFrom(null);
        setPicking(false);
      }
      setWho(w);
    },
  });
  // Tapping a day in Week or Month opens it in Day view (without JS: today's Day view).
  // The Add form, on the day shown (never a past one), for a person (null: Family)
  // and, from a tap in Day view, at that time.
  const pickEvent = (e: Placed, day?: string) => {
    touch();
    setTapped(e);
    setTappedDay(day);
  };
  // A work stretch in Coming up opens its first status event, on today.
  const pickRun = (id: string) => {
    const all = upcoming ? place(upcoming.events, tz) : [];
    const first = all.find((p) => p.id === id);
    // A merged stretch keeps its first event's id; today's own event is the one to remove from.
    const e = first && (all.find((p) => p.all_day && p.block === first.block && p.member_id === first.member_id && onDay(p, today)) ?? first);
    if (e) pickEvent(e, today);
  };
  const hhmm = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
  // Edit opens the Add form on the event's own calendar (it can't move calendars).
  const editEvent = (e: Placed) => {
    touch();
    setTapped(null);
    if (!e.ref) return;
    const group = data?.members.find((m) => m.id === e.member_id)?.is_group;
    setAsk((a) => ({
      day: e.startDay,
      who: group ? null : e.member_id,
      time: e.all_day ? undefined : hhmm(e.startMin),
      n: (a?.n ?? 0) + 1,
      edit: { id: e.id, ref: e.ref!, member_id: e.member_id, title: e.title, allDay: e.all_day, end: e.all_day ? "10:00" : hhmm(e.endMin), location: e.location ?? "", notes: e.notes ?? "" },
    }));
  };
  // The screen shows the change at once; the next refresh brings Google's copy.
  const mapEvents = (f: (events: DisplayEvent[]) => DisplayEvent[]) => {
    const fix = (d: DisplayData | null) => (d ? { ...d, events: f(d.events) } : d);
    setData(fix);
    setUpcoming(fix);
    for (const [k, v] of cache.current) cache.current.set(k, fix(v)!);
  };
  const dropEvent = (id: string) => {
    setTapped(null);
    mapEvents((events) => events.filter((e) => e.id !== id));
  };
  const patchEvent = (c: Edited) =>
    mapEvents((events) =>
      events.map((e) => {
        if (e.id !== c.id) return e;
        const start = c.time ? new Date(`${c.day}T${c.time}:00`) : null;
        return {
          ...e,
          title: c.title,
          location: c.location,
          notes: c.notes,
          all_day: !start,
          start: start ? start.toISOString() : c.day,
          end: start ? new Date(start.getTime() + c.minutes * 60_000).toISOString() : shift(c.day, 1),
        };
      }),
    );
  const addFor = (id: string | null, minute?: number) => {
    touch();
    const time = minute === undefined ? undefined : `${String(Math.floor(minute / 60)).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`;
    setAsk((a) => ({ day: shown < today ? today : shown, who: id, time, n: (a?.n ?? 0) + 1 }));
  };
  // Swipe sideways for the next or previous day, week or month. Not from the
  // screen's edges (Safari's back and forward), and only when mostly sideways,
  // so scrolling and taps still work.
  const EDGE = 32;
  const swipeStart = (e: PointerEvent) => {
    swiped.current = false;
    // Not from fields or the Add form, where a drag selects text.
    const inForm = e.target instanceof Element && e.target.closest("input, textarea, select, form, [data-noswipe]");
    const edge = inForm || e.clientX < EDGE || e.clientX > window.innerWidth - EDGE;
    swipe.current = edge || !e.isPrimary || (e.pointerType === "mouse" && e.button !== 0) ? null : { x: e.clientX, y: e.clientY };
  };
  const swipeEnd = (e: PointerEvent) => {
    const s = swipe.current;
    swipe.current = null;
    if (!s) return;
    const dx = e.clientX - s.x;
    const dy = e.clientY - s.y;
    if (Math.abs(dx) >= (view === "month" ? 40 : 60) && Math.abs(dx) > 2 * Math.abs(dy)) {
      swiped.current = true;
      step(dx < 0 ? 1 : -1);
    }
  };
  // A swipe isn't also a tap on what it started on.
  const swipeClick = (e: MouseEvent) => {
    if (!swiped.current) return;
    swiped.current = false;
    e.preventDefault();
    e.stopPropagation();
  };
  const pick = (id: string) => go(view, focus === id ? null : id);
  const away = view === "month" ? shown.slice(0, 7) !== today.slice(0, 7) : view === "week" ? start !== range("week", today, mon)[0] : shown !== today;
  const c = clock(here.minutes);
  // The screen saver shows it as full screen: no title row, controls or hint.
  const boardView = (d: DisplayData, saver = false) => (
  <Board
    data={d}
    pins={d.pins ?? []}
    chores={(d.chores ?? []).filter((c) => !c.due_on)}
    pictures={d.cards ?? []}
    onCard={cardAction}
    ticks={ticks}
    onTick={tick}
    onAdd={addTodo}
    onDelete={deleteTodo}
    onEdit={editTodos}
    saveFailed={saveFailed > 0 || addNote}
    today={today}
    tz={tz}
    theme={theme}
    full={full || saver}
    saver={saver}
    onFull={() => setFull(true)}
    onLayout={(layout, saved) => setLocal((x) => ({ ...x, layout: { ...layout, removed: x.layout?.removed } }), saved)}
  />
  );
  const wake = () => {
    setAsleep(false);
    touch();
  };
  const heading = new Date(`${today}T12:00:00Z`);

  return (
    <div ref={own} className="fixed inset-0 z-[60] overflow-hidden [overflow-wrap:anywhere]" style={{ background: theme.bg, color: theme.ink, zoom: TEXT_ZOOM[screen?.text ?? "m"] }} onPointerDown={touch}>
      {/* The installed app's status bar follows the day or night background. */}
      <meta name="theme-color" content={theme.bg} />
      {night && screen?.dim !== false && <div aria-hidden className="pointer-events-none fixed inset-0 z-[70]" style={{ background: "rgba(48, 24, 0, 0.32)" }} />}
      {offline && data && !sample && (
        <div role="status" className="pointer-events-none fixed left-1/2 top-2 z-[75] -translate-x-1/2 rounded-full border px-4 py-1.5 text-[14px] font-semibold shadow-md" style={{ background: "#fff4d6", borderColor: "#e0b44c", color: "#6b4a00" }}>
          Offline, showing what was last loaded{loadedAt ? `, last updated ${loadedAt}` : ""}.
        </div>
      )}
      {data && !preview && screen?.voice !== "off" && <OmaVoice theme={theme} onChanged={refreshNow} />}
      {sample && !preview && process.env.OMA_DEMO === "1" && <Tour />}
      {data && !sample && !preview && process.env.OMA_PILOT === "1" && <Tour steps={PILOT_STEPS} />}
      {picking && view === "month" && (
        <MonthPicker
          shown={shown}
          today={today}
          theme={theme}
          onClose={() => setPicking(false)}
          onPick={(month) => {
            touch();
            setPicking(false);
            setAnchor(month === today.slice(0, 7) ? null : `${month}-01`);
          }}
        />
      )}
      {flightOpen && planeShown && (
        <FlightPanel
          theme={theme}
          tz={tz}
          onClose={() => setFlightOpen(false)}
          callsign={flightSign}
          live={flight.live}
          onChanged={() => {
            refreshNow();
            void flight.reload();
          }}
        />
      )}
      {data && !preview && <KitchenTimers server={data.timers ?? []} people={data.timer_people ?? []} theme={theme} picking={timerPick} onClose={() => setTimerPick(false)} />}
      {asleep && idleBoard && data ? (
        <div className="fixed inset-0 z-[80] flex flex-col p-1.5" style={{ background: theme.bg }}>
          <div inert className="pointer-events-none flex min-h-0 flex-1 flex-col">{boardView(data, true)}</div>
          <button type="button" aria-label="Wake the screen" onClick={wake} className="absolute inset-0" />
        </div>
      ) : (
        asleep && <Saver cards={photos} onWake={wake} />
      )}
      <div className={`grid h-full gap-4 ${fullBoard ? "p-1.5" : "p-4 min-[1100px]:gap-5 min-[1100px]:p-5"} ${fullBoard ? "grid-cols-1" : "grid-cols-[minmax(0,1fr)_232px] min-[1100px]:grid-cols-[minmax(0,1fr)_280px]"}`} style={{ transform: `translate(${dx}px, ${dy}px)`, transition: "transform 20s linear" }}>
        {/* Inside the grid so enlarged cards and their ✕ (z-50 and up) cover it. */}
        {full && board && (
          <div className="fixed right-4 top-4 z-[49] flex items-center gap-2 min-[1100px]:right-5 min-[1100px]:top-5" style={SERIF}>
            {/* A solid pill above every card (they top out at z-45), so a card in the corner slides under it. */}
            <span className="flex h-12 items-center whitespace-nowrap rounded-full border px-4 shadow-sm" style={{ background: theme.panel, borderColor: theme.line, color: theme.ink }}><span className="text-[26px] font-bold leading-none">{c.time.includes(":") ? c.time : `${c.time}:00`}</span><span className="ml-1 text-[14px] font-bold">{c.ampm}</span></span>
            <CloseX onClose={() => setFull(false)} label="Exit full screen" className="" style={{ background: theme.panel, borderColor: theme.line, color: theme.ink }} />
          </div>
        )}
        <main className="flex min-h-0 min-w-0 flex-col">
          <header className={`${fullBoard ? "hidden" : "flex"} items-start justify-between`}>
            <div>
              <h1 className="text-[28px] font-bold leading-tight min-[1100px]:text-[34px]" style={SERIF}>
                {DOW[heading.getUTCDay()] === "Sun" ? "Sunday" : heading.toLocaleDateString("en-US", { weekday: "long", timeZone: "UTC" })}, {MONTHS[heading.getUTCMonth()]} {heading.getUTCDate()}
              </h1>
              {showHolidays && holidayOn(today) && <HolidayTag name={holidayOn(today)!} night={theme.night} />}
              {yearlyOn(yearly, today).length > 0 && <div className="mt-1 flex flex-wrap gap-1"><YearlyTags marks={yearlyOn(yearly, today)} night={theme.night} /></div>}
            </div>
            <div className="flex items-center gap-2">
            {planeShown && !preview && <FlightButton theme={theme} airborne={!!flight.live?.found && flight.live.airborne} onOpen={() => setFlightOpen(true)} />}
            {data && !preview && (
              <button
                type="button"
                onClick={() => setTimerPick(true)}
                aria-label="Kitchen timer"
                className="flex h-11 w-11 items-center justify-center rounded-full border"
                style={{ borderColor: theme.line, background: theme.panel, color: theme.ink }}
              >
                <svg aria-hidden viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                  <circle cx="12" cy="14" r="7" />
                  <path d="M12 14V10.5M10 3h4M12 3v4" />
                </svg>
              </button>
            )}
            <a
              href="/display/settings"
              aria-label="Settings"
              data-tour="settings"
              className="flex h-11 w-11 items-center justify-center rounded-full border"
              style={{ borderColor: theme.line, background: theme.panel, color: theme.ink }}
            >
              {/* Drawn, not the ⚙ character, which iPad shows as a colour emoji. */}
              <svg aria-hidden viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
                <circle cx="12" cy="12" r="3" />
              </svg>
            </a>
            <div className="ml-2 shrink-0 whitespace-nowrap text-right" style={SERIF}>
              <span className="text-[40px] font-bold leading-none min-[1100px]:text-[46px]">{c.time.includes(":") ? c.time : `${c.time}:00`}</span>
              <span className="ml-1 text-[18px] font-bold">{c.ampm}</span>
            </div>
            </div>
          </header>

          <div className={`mt-2 ${fullBoard ? "hidden" : "flex"} flex-wrap items-center gap-x-2 gap-y-2`}>
            <div data-tour="views" className="flex rounded-xl p-1" style={{ background: theme.night ? "#262b2e" : "#ebe6da" }}>
              {views.map((v) => (
                <a
                  key={v}
                  data-tour={v}
                  {...go(v, focus)}
                  aria-current={view === v ? "page" : undefined}
                  className="whitespace-nowrap rounded-lg px-3 py-2 text-[16px] font-medium min-[900px]:px-[14px] min-[1100px]:px-5 min-[1100px]:py-2.5 min-[1100px]:text-[17px]"
                  style={view === v ? { background: theme.night ? "#ece8df" : "#2f6b3a", color: theme.night ? "#15181a" : "#fff" } : {}}
                >
                  {v === "day" ? "Day by person" : v === "week" ? "Week" : v === "month" ? "Month" : "Pinboard"}
                </a>
              ))}
            </div>
            {data && (view === "week" || view === "month") && (
              <details className="relative">
                <summary
                  className="flex h-11 cursor-pointer list-none items-center gap-1.5 rounded-xl border px-4 text-[16px] font-semibold min-[1100px]:text-[17px]"
                  style={{ borderColor: theme.line, background: theme.panel, color: theme.ink }}
                >
                  {people.find((p) => p.id === focus)?.name ?? "Everyone"} <span aria-hidden className="text-[12px]">▼</span>
                </summary>
                <div className="absolute left-0 top-full z-50 mt-1 flex min-w-[170px] flex-col rounded-xl border p-1 shadow-xl" style={{ background: theme.panel, borderColor: theme.line }}>
                  {[{ id: null, name: "Everyone" }, ...people].map((p) => (
                    <a
                      key={p.id ?? "all"}
                      {...go(view, p.id)}
                      onClickCapture={(e) => e.currentTarget.closest("details")?.removeAttribute("open")}
                      aria-current={focus === p.id ? "true" : undefined}
                      className="flex min-h-11 items-center rounded-lg px-3 text-[17px]"
                      style={focus === p.id ? { background: theme.bg, fontWeight: 600 } : undefined}
                    >
                      {p.name}
                    </a>
                  ))}
                </div>
              </details>
            )}
            {data && view !== "board" && (
              <button type="button" onClick={() => addFor(focus)} aria-label="Add an event or to-do" className="flex h-11 w-11 items-center justify-center rounded-full border text-[26px] leading-none" style={{ borderColor: theme.line, background: theme.panel, color: theme.ink, fontFamily: "system-ui, sans-serif" }}>
                +
              </button>
            )}
          </div>
          {notes.length > 0 && (
            <p className="mt-1.5 text-[12px] min-[1100px]:text-[13px]" style={{ color: theme.muted }}>
              {notes.join(" ")}
            </p>
          )}

          <section
            className="mt-2 flex min-h-0 flex-1 flex-col"
            style={board ? undefined : { touchAction: "pan-y" }}
            onPointerDown={board ? undefined : swipeStart}
            onPointerUp={board ? undefined : swipeEnd}
            onPointerCancel={() => (swipe.current = null)}
            onClickCapture={swipeClick}
            onDragStart={board ? undefined : (e) => e.preventDefault()}
          >
            {/* The add-event form and event cards open over the calendar's top right, above Pinboard cards (up to z-46). */}
            <div className="relative z-[48] h-0">
              <AddEvent data={upcoming ?? data} today={today} theme={theme} onUse={touch} ask={ask} onTodo={addTodo} onEdited={patchEvent} onChanged={refreshNow} />
              {tapped && data && (
                <EventCard
                  data={data}
                  e={tapped}
                  when={whenOf(tapped, tz)}
                  theme={theme}
                  onClose={closeCard}
                  onEdit={(tapped.all_day ? shift(tapped.start, 1) === tapped.end : Date.parse(tapped.end) - Date.parse(tapped.start) <= 86_400_000) ? () => editEvent(tapped) : undefined}
                  onDeleted={() => {
                    dropEvent(tapped.id);
                    refreshNow();
                  }}
                  status={tapped.all_day && ringIndex(data, tapped) >= 0 ? ringLabel(data, tapped) : undefined}
                  day={tappedDay}
                  onRemoved={(undo, whole) => {
                    if (whole) dropEvent(tapped.id);
                    else setTapped(null);
                    refreshNow();
                    setRemoved({ undo });
                  }}
                />
              )}
              {removed && (
                <div role="status" className="fixed bottom-6 left-1/2 z-50 flex -translate-x-1/2 items-center gap-4 rounded-full px-5 py-2 text-[17px] shadow-xl" style={{ background: theme.night ? "#ece8df" : "#26231d", color: theme.night ? "#15181a" : "#fff" }}>
                  {removed.failed ? "Couldn't put it back." : "Removed."}
                  {!removed.failed && (
                    <button
                      type="button"
                      className="min-h-11 font-semibold underline"
                      onClick={async () => {
                        touch();
                        const undo = removed.undo;
                        setRemoved(null);
                        try {
                          const res = await fetch("/display/events/clear-status/undo", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ undo }), cache: "no-store" });
                          if (!res.ok) throw new Error();
                          refreshNow();
                        } catch {
                          setRemoved({ undo, failed: true });
                        }
                      }}
                    >
                      Undo
                    </button>
                  )}
                </div>
              )}
            </div>
            {!data ? (
              <div className="flex flex-1 items-center justify-center text-xl" style={{ color: theme.muted }}>
                Loading the calendar…
              </div>
            ) : (
              <>
              {/* Kept loaded while another view shows, so coming back is instant. */}
              <div className={board ? "contents" : "hidden"}>{boardView(data)}</div>
              {board ? null : view === "day" ? (
              // Positions the Day view's sticker zone (sticker-zone.ts).
              <div className="relative flex min-h-0 flex-1 flex-col">
                {(
                  <div className="mb-2 flex flex-wrap items-center gap-3">
                    {cameFrom && (
                    <button
                      type="button"
                      onClick={() => {
                        touch();
                        setView(cameFrom.view);
                        setAnchor(cameFrom.anchor);
                        setCameFrom(null);
                      }}
                      className="flex min-h-11 items-center"
                    >
                      <span className="rounded-xl border px-3.5 py-1.5 text-[15px]" style={{ borderColor: theme.line, background: theme.panel }}>
                        ← Back to {cameFrom.view === "week" ? "week" : "month"}
                      </span>
                    </button>
                    )}
                    <h2 className="text-[22px] font-bold min-[1100px]:text-[26px]" style={SERIF}>
                      {new Date(`${shown}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: shown.slice(0, 4) === today.slice(0, 4) ? undefined : "numeric", timeZone: "UTC" })}
                    </h2>
                    {showHolidays && shown !== today && holidayOn(shown) && <HolidayTag name={holidayOn(shown)!} night={theme.night} />}
                    {shown !== today && <YearlyTags marks={yearlyOn(yearly, shown)} night={theme.night} />}
                    {shown !== today && <TodayPill theme={theme} onClick={() => (touch(), setAnchor(null), setCameFrom(null))} />}
                    <div data-stickers className="flex flex-auto">
                      <DayStickers key={shown} day={shown} today={today} list={dayStickers} marks={yearlyOn(yearly, shown)} mine={data.my_stickers ?? []} theme={theme} {...stickerActs} />
                    </div>
                  </div>
                )}
                {shown === today && weather && <WeatherStrip weather={weather} tz={tz} now={now} theme={theme} />}
                <DayView data={data} placed={placed} day={shown} theme={theme} nowMin={shown === today ? here.minutes : null} focus={focus} pick={pick} onAdd={shown >= today ? addFor : undefined} onPick={(e) => pickEvent(e, shown)} />
              </div>
            ) : (
              <>
                <div className="mb-2 flex items-center justify-between gap-3">
                  <h2 className="min-w-[9.8em] shrink-0 whitespace-nowrap text-[22px] font-bold min-[1100px]:text-[26px]" style={SERIF}>
                    {view === "month" ? (
                      <button type="button" onClick={() => (touch(), setPicking(true))} aria-label={`${MONTHS[Number(shown.slice(5, 7)) - 1]} ${shown.slice(0, 4)}, pick a month`} className="min-h-11">
                        {`${MONTHS[Number(shown.slice(5, 7)) - 1]} ${shown.slice(0, 4)}`}
                      </button>
                    ) : `Week of ${MONTHS[Number(start.slice(5, 7)) - 1]} ${dom(start)}`}
                  </h2>
                  <Legend data={data} theme={theme} focus={focus} />
                  <div className="flex gap-2">
                    <button type="button" onClick={() => step(-1)} aria-label={`Previous ${view === "week" ? "week" : "month"}`} className="flex h-11 w-11 items-center justify-center rounded-full border text-[26px] leading-none disabled:opacity-35" style={{ borderColor: theme.line, background: theme.panel, color: theme.ink, fontFamily: "system-ui, sans-serif" }}>
                      ‹
                    </button>
                    <button type="button" disabled={!away} onClick={() => (touch(), setAnchor(null))} aria-label={`Back to this ${view === "week" ? "week" : "month"}`} className="flex h-11 w-11 items-center justify-center rounded-full border text-[26px] leading-none disabled:opacity-35" style={{ borderColor: theme.line, background: theme.panel, color: theme.ink, fontFamily: "system-ui, sans-serif" }}>
                      <svg aria-hidden viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="8" /><circle cx="12" cy="12" r="2.5" fill="currentColor" /></svg>
                    </button>
                    <button type="button" onClick={() => step(1)} aria-label={`Next ${view === "week" ? "week" : "month"}`} className="flex h-11 w-11 items-center justify-center rounded-full border text-[26px] leading-none disabled:opacity-35" style={{ borderColor: theme.line, background: theme.panel, color: theme.ink, fontFamily: "system-ui, sans-serif" }}>
                      ›
                    </button>
                  </div>
                </div>
                {view === "week" ? (
                  <WeekView data={shownData ?? data} placed={placed} start={start} today={today} theme={theme} weather={weather} who={who} onOpen={onOpen} onRing={pickEvent} holidays={showHolidays} yearly={yearly} dayStickers={dayStickers} mine={data.my_stickers ?? NO_MINE} stickerActs={stickerActs} />
                ) : (
                  <MonthView data={shownData ?? data} placed={placed} start={start} end={end} month={shown.slice(0, 7)} today={today} theme={theme} who={who} onOpen={onOpen} onRing={pickEvent} mon={mon} holidays={showHolidays} yearly={yearly} dayStickers={dayStickers} mine={data.my_stickers ?? NO_MINE} stickerActs={stickerActs} />
                )}
              </>
            )}
              </>
            )}
          </section>
        </main>

        <aside className={`${fullBoard ? "hidden" : "flex"} min-h-0 flex-col gap-4 overflow-y-auto overscroll-contain`}>
          {boxes.coming && <Upcoming data={upcoming} tz={tz} now={now} theme={theme} holidays={showHolidays} yearly={yearly} onRun={pickRun} rows={routines.length ? 2 : dueSoon.length ? 4 : 6} />}
          {boxes.chores && routines.length > 0 && (
            <ChoresColumn
              data={(upcoming ?? data)!}
              routines={routines}
              ticks={ticks}
              onTick={(id, done) => {
                touch();
                void tick(id, done, "routines");
              }}
              theme={theme}
            />
          )}
          {boxes.due && dueSoon.length > 0 && (
            <DueSoon
              data={(upcoming ?? data)!}
              items={dueSoon}
              ticks={ticks}
              today={today}
              onTick={(id, done) => {
                touch();
                void tick(id, done);
              }}
              theme={theme}
            />
          )}
          {data?.morning && !preview && <Morning text={data.morning} theme={theme} />}
          {data?.dinner && !preview && <Dinner plan={data.dinner} theme={theme} onTouch={touch} onVoted={refreshNow} />}
          {boxes.oma && <MomBot data={upcoming} tz={tz} now={now} theme={theme} compact={routines.length > 0 && dueSoon.length > 0} />}
          {data && !preview && <Groceries server={data.groceries ?? []} theme={theme} onTouch={touch} onSaved={(f) => setLocal((d) => ({ ...d, groceries: f(d.groceries ?? []) }))} />}
        </aside>
      </div>
    </div>
  );
}

function Legend({ data, theme, focus }: { data: DisplayData; theme: Theme; focus: string | null }) {
  const groups = new Set(data.members.filter((m) => m.is_group).map((m) => m.id));
  return (
    <div className="flex flex-1 flex-wrap justify-center gap-x-3 gap-y-0.5 text-[12px] min-[1100px]:gap-x-4 min-[1100px]:text-[13px]" style={{ color: theme.muted }}>
      {tagsOf(data).map((t, i) => ({ t, i })).reverse().filter(({ t }) => t.enabled && (!focus || !t.member_id || t.member_id === focus || groups.has(t.member_id))).map(({ t, i }) => {
        return (
          <span key={t.id} className="flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-[3px]" style={{ border: `2.5px solid ${theme.rings[i]}` }} />
            {ringName(data, i)}
          </span>
        );
      })}
    </div>
  );
}

// A status is named once: on its first day, or on `carried` (the week's or
// month's first day) when it started before `from`, the first day shown.
function ringsOn(data: DisplayData, placed: Placed[], day: string, short = false, from = day, carried = from) {
  const hits = placed.filter((e) => e.all_day && ringIndex(data, e) >= 0 && onDay(e, day));
  const order = [...new Set(hits.map((e) => ringIndex(data, e)))].sort((a, b) => a - b);
  const labels = hits
    .filter((e) => (e.startDay >= from ? e.startDay : carried) === day)
    .sort((a, b) => ringIndex(data, b) - ringIndex(data, a))
    .map((e) => ({
      id: e.id,
      text: short ? ringName(data, ringIndex(data, e)) : ringLabel(data, e),
      i: ringIndex(data, e),
    }));
  return { order, labels };
}

function Card({ data, e, theme, compact, day }: { data: DisplayData; e: Placed; theme: Theme; compact?: boolean; day?: string }) {
  const [bg, fg] = theme.cards[Math.min(memberIndex(data.members, e.member_id), theme.cards.length - 1)];
  return (
    <div className={`rounded-md py-1.5 ${compact ? "px-2 portrait:px-1" : "px-2"}`} style={{ background: tint(e.title, theme.night, bg), borderLeft: `4px solid ${fg}`, color: theme.night ? fg : theme.ink }}>
      {!e.all_day && <div className="text-[12px] font-medium" style={{ color: fg }}>{(day && carried(e, day)) || timeLabel(e.startMin)}</div>}
      {compact ? (
        <FitWords><div className="line-clamp-3 text-[14px] font-semibold leading-tight">{e.title}</div></FitWords>
      ) : (
        <div className="text-[15px] font-semibold leading-tight">{e.title}</div>
      )}
      <Dots data={data} e={e} theme={theme} />
    </div>
  );
}

// Side-by-side lanes for events that overlap in one column (each card is at
// least 30 minutes tall on screen, so that counts as overlapping too).
function lanes(events: { id: string; s: number; f: number }[]) {
  const out = new Map<string, { lane: number; of: number }>();
  const sorted = [...events].sort((a, b) => a.s - b.s || b.f - a.f);
  let cluster: { id: string; lane: number }[] = [];
  let ends: number[] = [];
  let clusterEnd = -1;
  const flush = () => {
    for (const c of cluster) out.set(c.id, { lane: c.lane, of: ends.length });
    cluster = [];
    ends = [];
  };
  for (const e of sorted) {
    const f = Math.max(e.f, e.s + 30);
    if (e.s >= clusterEnd) flush();
    let lane = ends.findIndex((end) => end <= e.s);
    if (lane < 0) lane = ends.push(f) - 1;
    else ends[lane] = f;
    cluster.push({ id: e.id, lane });
    clusterEnd = Math.max(clusterEnd, f);
  }
  flush();
  return out;
}

type Pick = (id: string) => { href: string; onClick: (e: MouseEvent) => void };

function TodayPill({ theme, onClick }: { theme: Theme; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="flex min-h-11 items-center">
      <span className="rounded-full px-3.5 py-1 text-[15px] font-semibold" style={{ background: theme.night ? "#ece8df" : "#2f6b3a", color: theme.night ? "#15181a" : "#fff" }}>Today</span>
    </button>
  );
}

function DayView({ data, placed, day, theme, nowMin, focus, pick, onAdd, onPick }: { data: DisplayData; placed: Placed[]; day: string; theme: Theme; nowMin: number | null; focus: string | null; pick: Pick; onAdd?: (id: string, minute: number) => void; onPick?: (e: Placed) => void }) {
  const everyone = data.members.filter((m) => !m.is_group);
  const people = focus ? everyone.filter((m) => m.id === focus) : everyone;
  const groups = new Set(data.members.filter((m) => m.is_group).map((m) => m.id));
  const todays = placed.filter((e) => onDay(e, day));
  const timed = todays.filter((e) => !e.all_day && !groups.has(e.member_id));
  // Family events belong to everyone, not a copy per column: all-day ones in a row
  // above the grid, timed ones as one band across the columns, behind the people's own.
  const shared = todays.filter((e) => groups.has(e.member_id) && e.all_day && ringIndex(data, e) < 0);
  const band = todays
    .filter((e) => !e.all_day && groups.has(e.member_id))
    .map((e) => ({ e, s: e.startDay === day ? e.startMin : 0, f: e.endDay === day ? e.endMin : 24 * 60 }));
  const bandLanes = lanes(band.map(({ e, s, f }) => ({ id: e.id, s, f })));
  // One person's column: a band would sit wholly behind their cards, so Family's go beside them.
  const solo = people.length === 1;
  // An hour of room around anything outside 7 AM to 9 PM.
  const first = Math.min(7 * 60, ...band.map(({ s }) => (s ? s - 60 : 0)), ...timed.map((e) => (e.startDay === day ? e.startMin - 60 : 0)));
  const last = Math.max(21 * 60, ...band.map(({ f }) => (f < 24 * 60 ? f + 60 : f)), ...timed.map((e) => (e.endDay === day ? e.endMin + 60 : 24 * 60)));
  const from = Math.max(0, Math.floor(first / 60) * 60);
  const to = Math.min(24 * 60, Math.ceil(last / 60) * 60);
  const span = to - from;
  const pct = (m: number) => `${((Math.min(Math.max(m, from), to) - from) / span) * 100}%`;
  const hours = Array.from({ length: span / 60 }, (_, i) => from + i * 60);
  // Large text or a long day squeezes the hour rows: then label every other hour so labels never overlap.
  const gridRef = useRef<HTMLDivElement>(null);
  const [rowPx, setRowPx] = useState(99);
  useEffect(() => {
    const el = gridRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setRowPx(el.clientHeight / (span / 60)));
    ro.observe(el);
    return () => ro.disconnect();
  }, [span]);
  const labelled = (h: number) => rowPx >= 18 || (h / 60) % 2 === 0;
  return (
    <div data-zone-card className="flex min-h-0 flex-1 flex-col rounded-2xl border p-4" style={{ background: theme.panel, borderColor: theme.line }}>
      <div data-zone-names className="grid gap-3" style={{ gridTemplateColumns: `56px repeat(${people.length}, minmax(0, 1fr))` }}>
        <div />
        {people.map((p) => {
          const mine = todays.filter((e) => e.member_id === p.id || groups.has(e.member_id));
          const strip = mine.filter((e) => e.all_day && (e.member_id === p.id || ringIndex(data, e) >= 0));
          return (
            <div key={p.id} className="@container min-w-0">
              <div className="flex items-center justify-between gap-1">
              <a {...pick(p.id)} className="flex min-h-11 min-w-0 items-center gap-2.5">
                {/* A narrow column (portrait, large text) keeps the name and drops the initial. */}
                <span className="hidden h-10 w-10 shrink-0 items-center @[115px]:flex justify-center rounded-full text-[18px] font-semibold text-white" style={{ background: p.color ?? theme.cards[everyone.indexOf(p)][1] }}>
                  {p.name.slice(0, 1)}
                </span>
                <div className="min-w-0">
                  <div className="truncate text-[19px] font-semibold leading-tight">{p.name}</div>
                  <div className="truncate text-[13px]" style={{ color: theme.muted }}>{mine.filter((e) => !e.all_day && e.member_id === p.id).length} today</div>
                </div>
              </a>
              </div>
              <div className="mt-2 flex min-h-[26px] flex-col gap-1">
                {strip.map((e) => {
                  const r = ringIndex(data, e);
                  return (
                    <div key={e.id} role="button" onClick={() => onPick?.(e)} className="truncate rounded-md px-2 py-0.5 text-[13px] font-medium" style={r >= 0 ? { border: `2.5px solid ${theme.rings[r]}`, color: theme.rings[r] } : { background: tint(e.title, theme.night, theme.night ? "#2a2924" : "#ebe6da") }}>
                      {r >= 0 ? ringLabel(data, e) : e.title}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
      {shared.length > 0 && (
        <div className="mt-2 flex items-center gap-2 overflow-hidden" aria-label="Family, for everyone">
          <span className="shrink-0 text-[13px] font-semibold" style={{ color: theme.muted }}>
            {nowMin !== null ? "Today" : "That day"}: {shared.length} for everyone
          </span>
          {shared.map((e) => {
            const [bg, fg] = theme.cards[Math.min(memberIndex(data.members, e.member_id), theme.cards.length - 1)];
            return (
              <div key={e.id} role="button" onClick={() => onPick?.(e)} className="min-w-0 shrink truncate rounded-md px-2 py-0.5 text-[13px] font-semibold" style={{ background: tint(e.title, theme.night, bg), borderLeft: `4px solid ${fg}`, color: theme.night ? fg : theme.ink }}>
                {e.title}
              </div>
            );
          })}
        </div>
      )}
      <div ref={gridRef} data-zone-grid className="relative mt-2 min-h-0 flex-1">
        {hours.map((h) => (
          <div key={h} className="absolute left-0 right-0 flex items-start" style={{ top: pct(h) }}>
            <span className="w-[56px] -translate-y-2 text-[12px]" style={{ color: theme.muted }}>{labelled(h) ? timeLabel(h) : ""}</span>
            <span className="flex-1 border-t" style={{ borderColor: theme.line }} />
          </div>
        ))}
        {nowMin !== null && nowMin >= from && nowMin <= to && (
          <div className="absolute left-[56px] right-0 z-10 border-t-2" style={{ top: pct(nowMin), borderColor: "#e0483e" }} />
        )}
        <div className="absolute inset-0 left-[68px] grid gap-3" style={{ gridTemplateColumns: `repeat(${people.length}, 1fr)` }}>
          {people.map((p) => (
            <div
              key={p.id}
              className="relative rounded-xl"
              style={{ background: statusFill(statusesOf(data, todays, p.id, groups).map((i) => theme.rings[i]), theme.night) }}
              // A tap on an empty spot starts an event for this person at that half hour.
              onClick={
                onAdd
                  ? (ev) => {
                      if (ev.target !== ev.currentTarget) return;
                      const r = ev.currentTarget.getBoundingClientRect();
                      const m = from + ((ev.clientY - r.top) / r.height) * span;
                      onAdd(p.id, Math.min(23 * 60 + 30, Math.max(0, Math.floor(m / 30) * 30)));
                    }
                  : undefined
              }
            >
              {(() => {
                const column = [
                  ...timed
                    .filter((e) => e.member_id === p.id)
                    .map((e) => ({ e, s: e.startDay === day ? e.startMin : 0, f: e.endDay === day ? e.endMin : 24 * 60 })),
                  ...(solo ? band : []),
                ];
                const placedLanes = lanes(column.map(({ e, s, f }) => ({ id: e.id, s, f })));
                return column.map(({ e, s, f }) => {
                  const { lane, of } = placedLanes.get(e.id) ?? { lane: 0, of: 1 };
                  const [bg, fg] = theme.cards[Math.min(memberIndex(data.members, e.member_id), theme.cards.length - 1)];
                  return (
                    <div key={e.id} role="button" onClick={() => onPick?.(e)} className="absolute z-[2] overflow-hidden rounded-md px-2 py-1" style={{ left: `calc(${(lane / of) * 100}% + ${lane ? 2 : 0}px)`, width: `calc(${100 / of}% - ${of > 1 ? 2 : 0}px)`, top: pct(s), height: `max(26px, calc(${pct(f)} - ${pct(s)} - 2px))`, background: tint(e.title, theme.night, bg), borderLeft: `4px solid ${fg}`, containerType: "size" }}>
                      {/* A card too short for two lines shows one, ending in "…", instead of a half-cut second line. */}
                      <div className={of > 1 ? "line-clamp-2 [@container(max-height:27px)]:line-clamp-1 text-[12px] font-semibold leading-[1.15]" : "truncate text-[14px] font-semibold"} style={{ color: theme.night ? fg : theme.ink }}>
                        {e.title}
                        <span className={`ml-2 text-[12px] font-normal ${of > 1 ? "hidden" : ""}`} style={{ color: fg }}>
                          {timeLabel(s)} to {timeLabel(f)}
                        </span>
                      </div>
                      
                    </div>
                  );
                });
              })()}
            </div>
          ))}
        </div>
        {band.length > 0 && !solo && (
          <div className="pointer-events-none absolute inset-0 left-[68px] z-[1]" aria-label="Family, at its times">
            {band.map(({ e, s, f }) => {
              const { lane, of } = bandLanes.get(e.id) ?? { lane: 0, of: 1 };
              const [bg, fg] = theme.cards[Math.min(memberIndex(data.members, e.member_id), theme.cards.length - 1)];
              return (
                <div key={e.id} role="button" onClick={() => onPick?.(e)} className="pointer-events-auto absolute overflow-hidden rounded-md px-2 py-1" style={{ left: `calc(${(lane / of) * 100}% + ${lane ? 2 : 0}px)`, width: `calc(${100 / of}% - ${of > 1 ? 2 : 0}px)`, top: pct(s), height: `max(26px, calc(${pct(f)} - ${pct(s)} - 2px))`, background: tint(e.title, theme.night, bg), borderLeft: `4px solid ${fg}` }}>
                  <div className="truncate text-[14px] font-semibold" style={{ color: theme.night ? fg : theme.ink }}>
                    {e.title}
                    <span className="ml-2 text-[12px] font-normal" style={{ color: fg }}>
                      {timeLabel(s)} to {timeLabel(f)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

type OnOpen = (day: string, e: MouseEvent) => void;

type StickerActs = {
  onTouch: () => void;
  onAdded: (s: DaySticker) => void;
  onGone: (id: string) => void;
  onSkipped: (id: string, day: string) => void;
  onYearly: (id: string, kind: string | null) => void;
  onLook: (id: string, day: string, look: Partial<DayLook>, every: boolean) => void;
};
type BoxStickers = { view: "month" | "week"; list: DaySticker[]; mine: MySticker[]; today: string; theme: Theme; acts: StickerActs };

// A Week or Month day box in three layers, so its sticker sits above the box's
// background but behind every word in it and in its neighbours: the background
// (a tap there opens the day), the sticker, then the words (marked "tap" to open
// it too; the rest lets taps through to the sticker).
function DayBox({ day, colors, radius, background, dim, href, label, onOpen, stickers, className, children }: {
  day: string; colors: string[]; radius: number; background: string; dim?: boolean; href: string; label: string;
  onOpen: OnOpen; stickers: BoxStickers; className: string; children: ReactNode;
}) {
  const { theme } = stickers;
  const opacity = dim ? 0.55 : 1;
  return (
    <div className="relative min-h-0 min-w-0">
      <Rings colors={colors} theme={theme} radius={radius} style={{ background, opacity }}>
        <a href={href} onClick={(e) => onOpen(day, e)} aria-hidden tabIndex={-1} className="block h-full" />
      </Rings>
      {!dim && stickersOn(stickers.list, day).length > 0 && (
        <DayStickers key={day} view={stickers.view} day={day} today={stickers.today} list={stickers.list} marks={NO_MARKS} mine={stickers.mine} theme={theme} {...stickers.acts} />
      )}
      <div className="pointer-events-none absolute inset-0 z-[2]" style={{ opacity }}>
        <Rings colors={colors.map(() => "transparent")} theme={{ ...theme, line: "transparent" }} radius={radius} style={{ overflow: "hidden" }}>
          <a href={href} onClick={(e) => onOpen(day, e)} aria-label={label} className={`pointer-events-none flex h-full flex-col [&_.tap]:pointer-events-auto ${className}`}>
            {children}
          </a>
        </Rings>
      </div>
    </div>
  );
}
const NO_MARKS: YearlyMark[] = [];
const NO_MINE: MySticker[] = [];

const WeekView = memo(function WeekView({ data, placed, start, today, theme, weather, who, onOpen, onRing, holidays, yearly, dayStickers, mine, stickerActs }: { mine: MySticker[]; stickerActs: StickerActs; onRing?: (e: Placed, day: string) => void; data: DisplayData; placed: Placed[]; start: string; today: string; theme: Theme; weather: DisplayWeather | null; who: string | null; onOpen: OnOpen; holidays: boolean; yearly: Yearly[]; dayStickers: DaySticker[] }) {
  const days = Array.from({ length: 7 }, (_, i) => shift(start, i));
  const stickers = useMemo<BoxStickers>(() => ({ view: "week", list: dayStickers, mine, today, theme, acts: stickerActs }), [dayStickers, mine, today, theme, stickerActs]);
  return (
    <div data-box-edge className="grid min-h-0 flex-1 grid-cols-7 gap-2">
      {days.map((day) => {
        const { order, labels } = ringsOn(data, placed, day, false, start, start);
        const items = placed
          .filter((e) => onDay(e, day) && ringIndex(data, e) < 0)
          .sort((a, b) => Number(b.all_day) - Number(a.all_day) || startOn(a, day) - startOn(b, day));
        return (
          <DayBox key={day} day={day} colors={order.map((i) => theme.rings[i])} radius={14} background={filled(day === today ? theme.today : theme.panel, order, theme)} href={displayHref("day", who)} label={`Open ${DOW[dow(day)]} ${dom(day)}`} onOpen={onOpen} stickers={stickers} className="gap-1.5 p-2 portrait:p-1">
              <div>
                <div className="tap w-fit">
                  <div className="text-[14px]" style={{ color: theme.muted }}>{DOW[dow(day)]}</div>
                  <div className="text-[26px] font-bold leading-none" style={SERIF}>{dom(day)}</div>
                </div>
                <div className="tap"><DayWeather weather={weather} day={day} theme={theme} /></div>
              </div>
              {holidays && holidayOn(day) && <FitWords className="tap"><HolidayTag name={holidayOn(day)!} night={theme.night} small wrap /></FitWords>}
              {yearlyOn(yearly, day).length > 0 && <FitWords className="tap"><YearlyTags marks={yearlyOn(yearly, day)} night={theme.night} small wrap /></FitWords>}
              {labels.map((l) => (
                <FitWords key={l.id} className="tap"><div role="button" onClick={(ev) => ringTap(ev, placed, l.id, day, onRing)} className="text-[12px] font-semibold leading-tight" style={{ color: theme.rings[l.i] }}>{l.text}</div></FitWords>
              ))}
              <div className="flex min-h-0 flex-col gap-1.5 overflow-hidden">
                {items.map((e) => <div key={e.id} className="tap"><Card data={data} e={e} theme={theme} compact day={day} /></div>)}
              </div>
          </DayBox>
        );
      })}
    </div>
  );
});

const MonthView = memo(function MonthView({ data, placed, start, end, month, today, theme, who, onOpen, onRing, mon, holidays, yearly, dayStickers, mine, stickerActs }: { mine: MySticker[]; stickerActs: StickerActs; onRing?: (e: Placed, day: string) => void; data: DisplayData; placed: Placed[]; start: string; end: string; month: string; today: string; theme: Theme; who: string | null; onOpen: OnOpen; mon: boolean; holidays: boolean; yearly: Yearly[]; dayStickers: DaySticker[] }) {
  const days: string[] = [];
  for (let d = start; d < end; d = shift(d, 1)) days.push(d);
  const stickers = useMemo<BoxStickers>(() => ({ view: "month", list: dayStickers, mine, today, theme, acts: stickerActs }), [dayStickers, mine, today, theme, stickerActs]);
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="relative z-[2] grid grid-cols-7 gap-1.5 pb-1 text-center text-[13px]" style={{ color: theme.muted }}>
        {(mon ? [...DOW.slice(1), DOW[0]] : DOW).map((d) => <div key={d}>{d}</div>)}
      </div>
      <div data-box-edge className="grid min-h-0 flex-1 grid-cols-7 gap-1.5" style={{ gridTemplateRows: `repeat(${days.length / 7}, 1fr)` }}>
        {days.map((day) => {
          const { order, labels } = ringsOn(data, placed, day, true, start, `${month}-01`);
          const items = placed.filter((e) => onDay(e, day) && ringIndex(data, e) < 0).sort((a, b) => Number(b.all_day) - Number(a.all_day) || startOn(a, day) - startOn(b, day));
          const inMonth = day.startsWith(month);
          // Snippets that fit under the ring labels: two at 1024 wide, three on larger iPads.
          const holiday = holidays ? holidayOn(day) : null;
          const dates = yearlyOn(yearly, day);
          const small = Math.max(0, 2 - labels.length - (holiday ? 1 : 0) - dates.length);
          const more = " more";
          const large = Math.max(0, 3 - labels.length - (holiday ? 1 : 0) - dates.length);
          return (
            <DayBox key={day} day={day} colors={order.map((i) => theme.rings[i])} radius={10} background={filled(day === today ? theme.today : inMonth ? theme.panel : "transparent", order, theme)} dim={!inMonth} href={displayHref("day", who)} label={`Open ${MONTHS[Number(day.slice(5, 7)) - 1]} ${dom(day)}`} onOpen={onOpen} stickers={stickers} className="gap-0.5 p-1.5">
                <div className="flex shrink-0 items-baseline justify-between gap-1">
                  <span className="tap shrink-0 whitespace-nowrap text-[14px] font-bold">{dom(day)}</span>
                  {/* The count sits on the date row so it can never be pushed out of the cell; tapping it opens the day, above any sticker. */}
                  {items.length > small && <span className={`tap -my-2 -mr-1.5 whitespace-nowrap py-2 pl-2 pr-1.5 text-[11px] ${items.length <= large ? "min-[1100px]:hidden" : ""}`} style={{ color: theme.muted }}><span className="min-[1100px]:hidden">+{items.length - small}<span className="max-[900px]:hidden">{more}</span></span>{items.length > large && <span className="hidden min-[1100px]:inline">+{items.length - large}{more}</span>}</span>}
                </div>
                {holiday && <div className="tap shrink-0 self-start leading-none"><HolidayTag name={holiday} night={theme.night} small /></div>}
                {dates.length > 0 && <div className="tap self-start"><YearlyTags marks={dates} night={theme.night} small /></div>}
                {labels.map((l) => (
                  <div key={l.id} role="button" onClick={(ev) => ringTap(ev, placed, l.id, day, onRing)} className="tap line-clamp-2 shrink-0 text-[11px] font-semibold leading-tight" style={{ color: theme.rings[l.i] }}>{l.text}</div>
                ))}
                {items.slice(0, large).map((e, n) => {
                  const [bg, fg] = theme.cards[Math.min(memberIndex(data.members, e.member_id), theme.cards.length - 1)];
                  return (
                    <div key={e.id} className={`tap shrink-0 truncate rounded px-1 text-[11px] leading-[1.35] ${n >= small ? "hidden min-[1100px]:block" : ""}`} style={{ background: tint(e.title, theme.night, bg), borderLeft: `3px solid ${fg}`, color: theme.night ? fg : theme.ink }}>
                      {e.title}{e.all_day ? "" : ` ${carried(e, day) ?? timeLabel(e.startMin)}`}
                    </div>
                  );
                })}
            </DayBox>
          );
        })}
      </div>
    </div>
  );
});

function soon(data: DisplayData | null, tz: string, now: Date) {
  if (!data) return [];
  return place(data.events, tz)
    .filter((e) => (e.all_day ? e.endDay > local(now, tz).day : new Date(e.end) > now))
    .sort((a, b) => (a.startDay + String(a.startMin).padStart(4, "0")).localeCompare(b.startDay + String(b.startMin).padStart(4, "0")));
}

function dateLabel(day: string) {
  const d = new Date(`${day}T12:00:00Z`);
  return `${DOW[d.getUTCDay()]} ${MONTHS[d.getUTCMonth()].slice(0, 3)} ${d.getUTCDate()}`;
}

function dayLabel(day: string, today: string) {
  return day <= today ? "Today" : day === shift(today, 1) ? "Tomorrow" : dateLabel(day);
}

// All-day ends are exclusive, so a Dec 6 to 13 copy reads "Sun Dec 6 to Sat Dec 12".
function whenLabel(e: Placed, today: string) {
  const day = dayLabel(e.startDay, today);
  if (!e.all_day) return `${day}, ${timeLabel(e.startMin)}`;
  const last = shift(e.endDay, -1);
  if (last <= e.startDay) return day;
  return e.startDay <= today ? `Until ${dateLabel(last)}` : `${day} to ${dateLabel(last)}`;
}

const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

// "today", "tomorrow", a day name within the week, else "Dec 31".
function nearDay(day: string, today: string) {
  if (day === today) return "today";
  if (day === shift(today, 1)) return "tomorrow";
  const d = new Date(`${day}T12:00:00Z`);
  if (day > today && day <= shift(today, 6)) return DAY_NAMES[d.getUTCDay()];
  return `${MONTHS[d.getUTCMonth()].slice(0, 3)} ${d.getUTCDate()}`;
}

// A run of one person's Working days, joined across events that
// touch or overlap, so a work trip reads as one line, not one per day.
type Stretch = { id: string; member_id: string; title: string; startDay: string; endDay: string };

function stretches(placed: Placed[]): Stretch[] {
  const blocks = placed
    // Samples never join (or become) a real work stretch.
    .filter((e) => e.all_day && e.block === "working" && !isSample(e.id))
    .sort((a, b) => a.member_id.localeCompare(b.member_id) || a.startDay.localeCompare(b.startDay));
  const out: Stretch[] = [];
  for (const e of blocks) {
    const last = out[out.length - 1];
    if (last && last.member_id === e.member_id && e.startDay <= last.endDay) {
      if (e.endDay > last.endDay) last.endDay = e.endDay;
    } else {
      out.push({ id: e.id, member_id: e.member_id, title: e.title, startDay: e.startDay, endDay: e.endDay });
    }
  }
  return out;
}

// "Cam starts work Sunday", "Cam gets home Saturday". Vacation gets no line
// here; its ring on the calendar is enough.
function stretchText(s: Stretch, data: DisplayData, today: string) {
  const name = data.members.find((m) => m.id === s.member_id)?.name ?? "";
  const last = shift(s.endDay, -1);
  if (s.startDay > today) return `${name} starts work ${nearDay(s.startDay, today)}`;
  if (s.startDay === today && last > today) return `${name} starts work today, gets home ${nearDay(last, today)}`;
  return `${name} gets home ${nearDay(last, today)}`;
}

function spanLabel(s: Stretch) {
  const last = shift(s.endDay, -1);
  return last <= s.startDay ? dateLabel(s.startDay) : `${dateLabel(s.startDay)} to ${dateLabel(last)}`;
}

type UpcomingItem = { id: string; member_id: string; title: string; when: string; key: string; holiday?: boolean; yearly?: YearlyMark; run?: boolean };

function upcomingItems(data: DisplayData, tz: string, now: Date): UpcomingItem[] {
  const today = local(now, tz).day;
  const placed = place(data.events, tz);
  const plain: UpcomingItem[] = soon({ ...data, events: data.events.filter((e) => !(e.all_day && e.block)) }, tz, now).map((e) => ({
    id: e.id, member_id: e.member_id, title: e.title, when: whenLabel(e, today),
    key: e.startDay + String(e.startMin).padStart(4, "0"),
  }));
  const runs: UpcomingItem[] = stretches(placed)
    .filter((s) => s.endDay > today)
    .map((s) => ({ id: s.id, member_id: s.member_id, title: stretchText(s, data, today), when: `${s.title}, ${spanLabel(s)}`, key: s.startDay + "0000", run: true }));
  const horizon = shift(today, SIDE_DAYS);
  return [...runs, ...plain].filter((i) => i.key.slice(0, 10) < horizon).sort((a, b) => a.key.localeCompare(b.key));
}

function Upcoming({ data, tz, now, theme, rows, holidays, yearly, onRun }: { data: DisplayData | null; tz: string; now: Date; theme: Theme; rows: number; holidays: boolean; yearly: Yearly[]; onRun?: (id: string) => void }) {
  const today = local(now, tz).day;
  const days: UpcomingItem[] = holidays
    ? holidaysBetween(today, shift(today, SIDE_DAYS)).map((h) => ({ id: `holiday-${h.day}`, member_id: "", title: h.name, when: dayLabel(h.day, today), key: `${h.day}0000`, holiday: true }))
    : [];
  const dates: UpcomingItem[] = yearlyBetween(yearly, today, shift(today, SIDE_DAYS)).map((m) => ({ id: `yearly-${m.id}-${m.day}`, member_id: "", title: m.label, when: dayLabel(m.day, today), key: `${m.day}0000`, yearly: m }));
  const items = data ? [...days, ...dates, ...upcomingItems(data, tz, now)].sort((a, b) => a.key.localeCompare(b.key)).slice(0, rows) : [];
  return (
    <div className="rounded-2xl border p-4" style={{ background: theme.panel, borderColor: theme.line }}>
      <h2 className="text-[20px] font-bold min-[1100px]:text-[22px]" style={SERIF}>Coming up</h2>
      <div className="mt-3 flex flex-col gap-2">
        {data && items.length === 0 && <p style={{ color: theme.muted }}>Nothing on the calendar this week.</p>}
        {data &&
          items.map((e) => {
            const who = data.members.find((m) => m.id === e.member_id);
            const [bg, fg] = theme.cards[Math.min(memberIndex(data.members, e.member_id), theme.cards.length - 1)];
            return (
              <div key={e.id} role={e.run && onRun ? "button" : undefined} onClick={e.run && onRun ? () => onRun(e.id) : undefined} className="flex items-center justify-between gap-2 rounded-xl border px-3 py-2" style={{ borderColor: theme.line }}>
                <div className="min-w-0">
                  <div className="line-clamp-2 text-[15px] font-medium leading-snug min-[1100px]:text-[16px]">{e.title}</div>
                  <div className="text-[13px]" style={{ color: theme.muted }}>{e.when}</div>
                </div>
                {e.yearly ? <YearlyTag name={e.yearly.kind === "birthday" ? "Birthday" : e.yearly.kind === "anniversary" ? "Anniversary" : "Yearly"} kind={e.yearly.kind} sticker={e.yearly.sticker} night={theme.night} small /> : e.holiday ? <HolidayTag name="Holiday" night={theme.night} small /> : <span className="shrink-0 rounded-full px-2 py-0.5 text-[12px] font-semibold" style={{ background: bg, color: fg }}>{who?.name}</span>}
              </div>
            );
          })}
      </div>
    </div>
  );
}

const CHORE_ROWS = 4;

// Today's recurring chores: tap a row to tick it. Ticks are saved through the
// display link and clear at midnight (tomorrow's list is new).
function ChoresColumn({ data, routines, ticks, onTick, theme }: {
  data: DisplayData; routines: DisplayRoutine[]; ticks: Ticks; onTick: (id: string, done: boolean) => void; theme: Theme;
}) {
  const row = (r: DisplayRoutine) => {
    const done = Boolean(r.id in ticks ? ticks[r.id] : r.done_at);
    const who = data.members.find((m) => m.id === r.member_id);
    const [, fg] = theme.cards[Math.min(memberIndex(data.members, r.member_id ?? ""), theme.cards.length - 1)];
    return (
      <button
        key={r.id}
        type="button"
        aria-pressed={done}
        onClick={() => onTick(r.id, !done)}
        className="flex min-h-[48px] items-center gap-3 rounded-xl border px-3 py-1.5 text-left"
        style={{ borderColor: theme.line }}
      >
        <span
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border-2 text-[17px] text-white"
          style={{ borderColor: done ? "#2f6b3a" : theme.muted, background: done ? "#2f6b3a" : "transparent" }}
        >
          {done ? "✓" : ""}
        </span>
        <span className="min-w-0 flex-1">
          <span className={`line-clamp-2 text-[15px] font-medium leading-snug ${done ? "line-through opacity-55" : ""}`}>
            {r.text} <span title="repeats" style={{ color: theme.muted }} className="text-[13px]">↻</span>
          </span>
          <span className="block text-[12px] leading-snug" style={{ color: theme.muted }}>
            <span className="font-semibold" style={{ color: theme.night ? fg : who?.color ?? fg }}>{who?.name}</span>
            {r.note ? `, ${r.note}` : ""}
          </span>
        </span>
      </button>
    );
  };
  const extra = routines.slice(CHORE_ROWS);
  return (
    <div data-tour="chores" className="rounded-2xl border p-4" style={{ background: theme.panel, borderColor: theme.line }}>
      <h2 className="text-[20px] font-bold min-[1100px]:text-[22px]" style={SERIF}>Today&apos;s chores</h2>
      <div className="mt-3 flex flex-col gap-2">
        {routines.slice(0, CHORE_ROWS).map(row)}
        {extra.length > 0 && (
          // A native disclosure, so "+N more" opens without scripts too; the
          // opened list scrolls in a short box so Mom Bot stays on screen.
          <details className="group">
            <summary className="cursor-pointer list-none rounded-xl py-2 text-center text-[14px] font-semibold" style={{ color: theme.muted }}>
              <span className="group-open:hidden">+{extra.length} more</span>
              <span className="hidden group-open:inline">Show fewer</span>
            </summary>
            <div className="flex max-h-[28vh] flex-col gap-2 overflow-y-auto">{extra.map(row)}</div>
          </details>
        )}
      </div>
    </div>
  );
}

const DUE_ROWS = 3;
const DUE_DAYS = 14;
const HOUSE = "house:";

// Oma's house jobs as Due soon rows (a tick saves to her house list).
function houseRows(rows: DisplayHouseRow[] | undefined, today: string): DisplayChore[] {
  return (rows ?? []).map((r) => ({
    id: HOUSE + r.key, member_id: HOUSE, text: r.name, due_on: r.due_on, house: true, line: r.line,
    done_at: r.done ? `${today}T12:00:00Z` : null,
  }));
}

// Dated to-dos due within two weeks, soonest first. Overdue ones stay until
// ticked; a tick shows until midnight, like the stickies.
function dueItems(chores: DisplayChore[], overrides: Record<string, { done_at: string | null }>, today: string, tz: string) {
  const ticks: Ticks = Object.fromEntries(Object.entries(overrides).map(([id, v]) => [id, v.done_at]));
  const horizon = shift(today, DUE_DAYS);
  return liveChores(chores.filter((c) => c.due_on && c.member_id && c.due_on <= horizon), ticks, today, tz)
    .sort((a, b) => (a.due_on ?? "").localeCompare(b.due_on ?? "") || a.text.localeCompare(b.text));
}

function dueLabel(day: string, today: string) {
  if (day < today) return `Overdue, was due ${dateLabel(day)}`;
  return day === today ? "Due today" : day === shift(today, 1) ? "Due tomorrow" : `Due ${dateLabel(day)}`;
}

// Today's dinner ideas: anyone at the screen taps a vote for anyone (Cam can also text his).
function Dinner({ plan, theme, onTouch, onVoted }: { plan: DisplayDinner; theme: Theme; onTouch: () => void; onVoted: () => void }) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  if (plan.state === "lapsed" && !plan.tonight) return null;
  const vote = async (member: string, pick: number) => {
    onTouch();
    setBusy(true);
    setFailed(false);
    try {
      const res = await fetch("/display/dinner/vote", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ member_id: member, pick, round: plan.round }), cache: "no-store" });
      // 409: the ideas changed (a text started a fresh round) before the tap; show the new ones.
      if (!res.ok && res.status !== 409) setFailed(true);
    } catch {
      setFailed(true);
    }
    setBusy(false);
    onVoted();
  };
  const chip = "min-h-11 rounded-xl border px-3 text-[15px] font-semibold disabled:opacity-50";
  return (
    <div className="rounded-2xl border p-4" style={{ background: theme.panel, borderColor: theme.line }}>
      {plan.tonight ? (
        <>
          <h2 className="text-[20px] font-bold min-[1100px]:text-[22px]" style={SERIF}>Tonight: {plan.tonight}</h2>
          {plan.said && <p className="mt-1 text-[14px] leading-snug" style={{ color: theme.muted }}>{plan.said.replace(/^Tonight: [^.]*\.\s*/, "")}</p>}
        </>
      ) : (
        <>
          <h2 className="text-[20px] font-bold min-[1100px]:text-[22px]" style={SERIF}>Dinner?</h2>
          <ol className="mt-2 flex flex-col gap-1 text-[15px] leading-snug">
            {plan.options.map((o, i) => (
              <li key={i}>
                <b>{i + 1}.</b> {o.title} <span style={{ color: theme.muted }}>({o.minutes} min{o.new ? ", new" : ""})</span>
              </li>
            ))}
          </ol>
          {plan.state === "ask_choose" ? (
            <div className="mt-3">
              <p className="text-[15px]">Still no match. Want me to choose?</p>
              <button type="button" disabled={busy} className={`${chip} mt-2`} style={{ borderColor: theme.line }} onClick={() => vote(Object.keys(plan.voters)[0], -1)}>Yes, pick for us</button>
            </div>
          ) : (
            Object.entries(plan.voters).map(([id, name]) => (
              <div key={id} className="mt-3">
                <p className="text-[14px] font-semibold">
                  {name}
                  {id in plan.votes && <span style={{ color: theme.muted }}> · voted {plan.votes[id] ? plan.votes[id] : "none"}</span>}
                </p>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  {[1, 2, 3, 0].map((n) => (
                    <button key={n} type="button" disabled={busy} aria-pressed={plan.votes[id] === n} className={chip} style={{ borderColor: theme.line, background: plan.votes[id] === n ? theme.line : "transparent" }} onClick={() => vote(id, n)}>
                      {n || "None"}
                    </button>
                  ))}
                  <button type="button" disabled={busy} className={chip} style={{ borderColor: theme.line }} onClick={() => vote(id, -1)}>Pick for us</button>
                </div>
              </div>
            ))
          )}
          {failed && <p className="mt-2 text-[14px]">That didn&apos;t go through. Try again.</p>}
        </>
      )}
    </div>
  );
}

// Oma's 7 AM summary, as she texted it to Cam; the server stops sending it at noon.
function Morning({ text, theme }: { text: string; theme: Theme }) {
  const [first, ...rest] = text.split("\n");
  return (
    <div className="rounded-2xl border p-4" style={{ background: theme.panel, borderColor: theme.line }}>
      <h2 className="text-[20px] font-bold min-[1100px]:text-[22px]" style={SERIF}>{first}</h2>
      <div className="mt-2 flex flex-col gap-1.5 text-[15px] leading-snug">
        {rest.map((line, i) => <p key={i}>{line}</p>)}
      </div>
    </div>
  );
}

function DueSoon({ data, items, ticks, today, onTick, theme }: {
  data: DisplayData; items: DisplayChore[]; ticks: Ticks; today: string; onTick: (id: string, done: boolean) => void; theme: Theme;
}) {
  const row = (c: DisplayChore) => {
    const done = Boolean(c.id in ticks ? ticks[c.id] : c.done_at);
    const late = !done && (c.due_on ?? "") < today;
    const who = data.members.find((m) => m.id === c.member_id);
    const [, fg] = theme.cards[Math.min(memberIndex(data.members, c.member_id ?? ""), theme.cards.length - 1)];
    const red = theme.night ? "#ff8a80" : "#b3261e";
    return (
      <button
        key={c.id}
        type="button"
        aria-pressed={done}
        onClick={() => onTick(c.id, !done)}
        className="flex min-h-[48px] items-center gap-3 rounded-xl border px-3 py-1.5 text-left"
        style={{ borderColor: late ? red : theme.line }}
      >
        <span
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border-2 text-[17px] text-white"
          style={{ borderColor: done ? "#2f6b3a" : late ? red : theme.muted, background: done ? "#2f6b3a" : "transparent" }}
        >
          {done ? "✓" : ""}
        </span>
        <span className="min-w-0 flex-1">
          <span className={`line-clamp-2 text-[15px] font-medium leading-snug ${done ? "line-through opacity-55" : ""}`}>{c.text}</span>
          <span className="block text-[12px] leading-snug" style={{ color: theme.muted }}>
            {c.house ? (
              <span className="mr-1 inline-block whitespace-nowrap rounded-full border px-1.5 font-semibold" style={{ borderColor: theme.muted, color: theme.muted }}>House</span>
            ) : who?.is_group ? (
              <span className="mr-1 inline-block whitespace-nowrap rounded-full border px-1.5 font-semibold" style={{ borderColor: theme.night ? fg : who.color ?? fg, color: theme.night ? fg : who.color ?? fg }}>{who.name}</span>
            ) : (
              <><span className="font-semibold" style={{ color: theme.night ? fg : who?.color ?? fg }}>{who?.name}</span>{", "}</>
            )}
            <span style={late ? { color: red, fontWeight: 600 } : undefined}>{dueLabel(c.due_on ?? today, today)}</span>
          </span>
          {c.house && c.line && !done && <span className="block truncate text-[12px] leading-snug" style={{ color: theme.muted }}>{c.line}</span>}
        </span>
      </button>
    );
  };
  const extra = items.slice(DUE_ROWS);
  return (
    <div className="rounded-2xl border p-4" style={{ background: theme.panel, borderColor: theme.line }}>
      <h2 className="text-[20px] font-bold min-[1100px]:text-[22px]" style={SERIF}>Due soon</h2>
      <div className="mt-3 flex flex-col gap-2">
        {items.slice(0, DUE_ROWS).map(row)}
        {extra.length > 0 && (
          // A native disclosure, so "+N more" opens without scripts too.
          <details className="group">
            <summary className="cursor-pointer list-none rounded-xl py-2 text-center text-[14px] font-semibold" style={{ color: theme.muted }}>
              <span className="group-open:hidden">+{extra.length} more</span>
              <span className="hidden group-open:inline">Show fewer</span>
            </summary>
            <div className="flex max-h-[28vh] flex-col gap-2 overflow-y-auto">{extra.map(row)}</div>
          </details>
        )}
      </div>
    </div>
  );
}

// Fixed template, not AI-written: it can only repeat what's on the calendar.
function MomBot({ data, tz, now, theme, compact = false }: { data: DisplayData | null; tz: string; now: Date; theme: Theme; compact?: boolean }) {
  if (!data) return null;
  const here = local(now, tz);
  const placed = place(data.events, tz);
  const name = (e: Placed) => data.members.find((m) => m.id === e.member_id)?.name ?? "";
  const greeting = here.minutes < 12 * 60 ? "Good morning!" : here.minutes < 17 * 60 ? "Good afternoon!" : "Good evening!";
  const lines = [greeting];
  const runs = stretches(placed);
  for (const r of runs.filter((x) => x.startDay <= here.day && here.day < x.endDay)) lines.push(`${stretchText(r, data, here.day)}.`);
  for (const e of placed.filter((x) => x.all_day && ringIndex(data, x) < 0 && onDay(x, here.day)).slice(0, 2)) {
    lines.push(`${name(e)}: ${e.title} today.`);
  }
  const next = placed
    .filter((e) => !e.all_day && e.startDay === here.day && e.startMin >= here.minutes)
    .sort((a, b) => a.startMin - b.startMin)[0];
  lines.push(next ? `Next: ${next.title} at ${timeLabel(next.startMin)}.` : "Nothing else on the calendar today.");
  const horizon = shift(here.day, SIDE_DAYS);
  const ahead = placed.filter((e) => e.all_day && !e.block && e.startDay > here.day && e.startDay < horizon).sort((a, b) => a.startDay.localeCompare(b.startDay))[0];
  const nextRun = runs.filter((r) => r.startDay > here.day && r.startDay < horizon).sort((a, b) => a.startDay.localeCompare(b.startDay))[0];
  if (nextRun && (!ahead || nextRun.startDay <= ahead.startDay)) lines.push(`Coming up: ${stretchText(nextRun, data, here.day)}.`);
  else if (ahead) lines.push(`Coming up: ${name(ahead)}, ${ahead.title}, ${whenLabel(ahead, here.day)}.`);
  const tomorrow = placed.filter((e) => !e.all_day && e.startDay === shift(here.day, 1)).sort((a, b) => a.startMin - b.startMin)[0];
  if (tomorrow) lines.push(`Tomorrow: ${name(tomorrow)}'s ${tomorrow.title.toLowerCase()} at ${timeLabel(tomorrow.startMin)}.`);
  return (
    <div data-tour="oma" className="rounded-2xl p-4" style={{ background: theme.night ? "#1f2a27" : "#e4efe6" }}>
      <div className="text-[13px] font-semibold tracking-wide" style={{ color: theme.muted }}>OMA</div>
      {compact ? (
        // A native disclosure, so tapping shows the rest without scripts too.
        <details className="group">
          <summary className="cursor-pointer list-none">
            <p className="mt-1 line-clamp-3 text-[14px] leading-snug group-open:line-clamp-none">{lines.join(" ")}</p>
            {lines.join(" ").length > 120 && (
              <span className="mt-1 block text-[13px] font-semibold" style={{ color: theme.muted }}>
                <span className="group-open:hidden">Show all</span>
                <span className="hidden group-open:inline">Show less</span>
              </span>
            )}
          </summary>
        </details>
      ) : (
        <p className="mt-2 text-[15px] leading-snug min-[1100px]:text-[17px]">{lines.join(" ")}</p>
      )}
    </div>
  );
}

// Drawn, not emoji, so they look the same on every screen and suit both themes.
function Icon({ kind, day = true, size }: { kind: WeatherIcon; day?: boolean; size: number }) {
  const sun = "#f2b632", cloud = "#9aa5ad", drop = "#4b8fe0";
  const cloudPath = <path d="M7 18h10a4 4 0 0 0 .4-8A6 6 0 0 0 6 11.5 3.5 3.5 0 0 0 7 18z" fill={cloud} />;
  const body =
    kind === "clear" ? (
      day ? (
        <g stroke={sun} strokeWidth="2" strokeLinecap="round">
          <circle cx="12" cy="12" r="4.5" fill={sun} />
          {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => (
            <line key={a} x1="12" y1="2.5" x2="12" y2="4.5" transform={`rotate(${a} 12 12)`} />
          ))}
        </g>
      ) : (
        <path d="M15.5 3.5a8.5 8.5 0 1 0 5 13.6A7 7 0 0 1 15.5 3.5z" fill="#d9d3a0" />
      )
    ) : kind === "partly" ? (
      <g>
        <circle cx="8.5" cy="8.5" r="4" fill={day ? sun : "#d9d3a0"} />
        {cloudPath}
      </g>
    ) : kind === "fog" ? (
      <g stroke={cloud} strokeWidth="2" strokeLinecap="round">
        <line x1="4" y1="9" x2="20" y2="9" /><line x1="6" y1="13" x2="18" y2="13" /><line x1="4" y1="17" x2="20" y2="17" />
      </g>
    ) : (
      <g>
        <g transform="translate(0 -3)">{cloudPath}</g>
        {kind === "rain" && <g stroke={drop} strokeWidth="2" strokeLinecap="round"><line x1="8" y1="17" x2="7" y2="21" /><line x1="12" y1="17" x2="11" y2="21" /><line x1="16" y1="17" x2="15" y2="21" /></g>}
        {kind === "snow" && <g fill="#cfe3f5"><circle cx="8" cy="19" r="1.4" /><circle cx="12" cy="21" r="1.4" /><circle cx="16" cy="19" r="1.4" /></g>}
        {kind === "storm" && <path d="M12 15l-2.5 4h3l-1.5 4 4-5.5h-3l1.5-2.5z" fill={sun} />}
      </g>
    );
  return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden className="inline-block shrink-0">{body}</svg>;
}

function hourLabel(h: number) {
  return h === 0 ? "12 AM" : h < 12 ? `${h} AM` : h === 12 ? "Noon" : `${h - 12} PM`;
}

// Now with today's high and low, then 7 readings 2 hours apart (14 hours ahead).
function WeatherStrip({ weather, tz, now, theme }: { weather: DisplayWeather; tz: string; now: Date; theme: Theme }) {
  const here = local(now, tz);
  const today = weather.days.find((d) => d.day === here.day);
  const hours = weather.hours
    .map((h) => ({ ...h, l: local(new Date(h.at), tz) }))
    .filter((h) => new Date(h.at).getTime() > now.getTime() - 3_600_000)
    .filter((_, i) => i % 2 === 0)
    .slice(0, 5);
  const wet = theme.night ? "#8cc4ff" : "#1f64b5";
  return (
    <div className="mb-1.5 flex items-center gap-3 rounded-xl border px-3 py-1" style={{ background: theme.panel, borderColor: theme.line }} aria-label={`Weather: ${weather.temp}°, ${weather.condition}`}>
      <div className="flex shrink-0 items-center gap-1.5 pr-3" style={{ borderRight: `1px solid ${theme.line}` }}>
        <Icon kind={weather.icon} day={weather.is_day} size={26} />
        <span className="text-[22px] font-bold leading-none" style={SERIF}>{weather.temp}°</span>
        {today && (
          <span className="ml-1 text-[14px]">
            {today.high}° <span style={{ color: theme.muted }}>/ {today.low}°</span>
          </span>
        )}
      </div>
      {/* Readings that don't fit (narrow or large text) wrap onto a hidden second line. */}
      <div className="flex h-5 min-w-0 flex-1 flex-wrap justify-between gap-x-3 overflow-hidden">
        {hours.map((h, i) => (
          <div key={h.at} className="flex h-5 shrink-0 items-center gap-1 whitespace-nowrap leading-none">
            <span className="text-[11px]" style={{ color: theme.muted }}>{i === 0 ? "Now" : hourLabel(h.l.minutes / 60)}</span>
            <Icon kind={h.icon} day={h.l.minutes >= 7 * 60 && h.l.minutes < 17 * 60} size={18} />
            <span className="text-[14px] font-semibold">{h.temp}°</span>
            {h.rain >= 20 && <span className="text-[12px] font-semibold" style={{ color: wet }}>{h.rain}%</span>}
          </div>
        ))}
      </div>
    </div>
  );
}

function DayWeather({ weather, day, theme }: { weather: DisplayWeather | null; day: string; theme: Theme }) {
  const d = weather?.days.find((x) => x.day === day);
  if (!d) return null;
  return (
    <div className="mt-1 flex flex-wrap items-center gap-x-1 gap-y-0.5 text-[13px] leading-none" title={d.condition}>
      <Icon kind={d.icon} size={16} />
      <span className="font-semibold">{d.high}°</span>
      <span style={{ color: theme.muted }}>{d.low}°</span>
      {d.rain >= 30 && <span style={{ color: theme.night ? "#8cc4ff" : "#1f64b5" }}>{d.rain}%</span>}
    </div>
  );
}
