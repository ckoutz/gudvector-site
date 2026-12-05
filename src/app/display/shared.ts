// Shared by the server render and the client screen. Dates are YYYY-MM-DD in
// the household's time zone.

import type { DisplayData } from "@/lib/household";

export type View = "day" | "week" | "month" | "board";

export const FALLBACK_TZ = "America/Los_Angeles";

// Set while client JS runs; without it the page carries a meta refresh.
export const DISPLAY_JS_COOKIE = "gv_display_js";

// The installed home-screen app keeps a copy of the key here too, so it can
// re-link itself if its cookie is ever lost.
export const DISPLAY_KEY_STORE = "gv_display_key";

export function markScriptRuns() {
  document.cookie = `${DISPLAY_JS_COOKIE}=1; path=/display; max-age=86400; samesite=strict`;
}

// Today's Day view as fetched for the first HTML.
export type InitialDisplay = {
  now: string;
  tz: string;
  view: View;
  // A person (non-group member id) the screen shows alone, with Family.
  who: string | null;
  data: DisplayData | null;
  upcoming: DisplayData | null;
};

export const VIEWS: readonly View[] = ["day", "week", "month", "board"];

// The address of a view, so the screen also works by plain links without JS.
// Plain /display is this screen's start view, so Day is named too.
export function displayHref(view: View, who: string | null): string {
  const q = new URLSearchParams();
  q.set("view", view);
  if (who) q.set("who", who);
  const s = q.toString();
  return s ? `/display?${s}` : "/display";
}

export function shift(day: string, days: number): string {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

// The side column's fetch: two weeks back and three ahead, so a work trip made
// of several events is seen whole (not cut at today or at the week's end).
export function sideRange(today: string): [string, string] {
  return [shift(today, -14), shift(today, 22)];
}

// Coming up lists only what starts within this many days.
export const SIDE_DAYS = 8;
export const dow = (day: string) => new Date(`${day}T12:00:00Z`).getUTCDay();
export const dom = (day: string) => Number(day.slice(8, 10));

export function local(instant: Date, tz: string): { day: string; minutes: number } {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(instant);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "00";
  return { day: `${get("year")}-${get("month")}-${get("day")}`, minutes: Number(get("hour")) * 60 + Number(get("minute")) };
}

// Weeks start on Sunday, or Monday when `mon`.
export function range(view: View, anchor: string, mon = false): [string, string] {
  const back = (day: string) => (dow(day) - (mon ? 1 : 0) + 7) % 7;
  if (view === "day" || view === "board") return [anchor, shift(anchor, 1)];
  if (view === "week") {
    const start = shift(anchor, -back(anchor));
    return [start, shift(start, 7)];
  }
  const first = `${anchor.slice(0, 8)}01`;
  const start = shift(first, -back(first));
  const nextMonth = shift(`${anchor.slice(0, 8)}28`, 7).slice(0, 8) + "01";
  const rows = Math.ceil((back(first) + (Date.parse(nextMonth) - Date.parse(first)) / 86_400_000) / 7);
  return [start, shift(start, rows * 7)];
}
