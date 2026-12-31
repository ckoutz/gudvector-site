// Counter display (household calendar) client. Server-side only: the display
// key lives in an httpOnly cookie and is sent to GVAS as a Bearer token.

import type { Yearly } from "./yearly";
import { gvasEnv } from "@/lib/gvas";
import { DEMO_FLIGHT } from "@/lib/demo";
import type { ScreenValues, StatusTag } from "@/lib/screen";

export const DISPLAY_COOKIE = "gv_display";

export type Block = "vacation" | "working";

// own_calendar is false while the person's events still go on the Family calendar.
// does_chores is false for a pet: no chores or to-dos go to them.
export type DisplayDinner = {
  round: number;
  state: "open" | "ask_choose" | "decided" | "lapsed";
  options: { title: string; minutes: number; new: boolean }[];
  // Member id -> 1..3, or 0 for none of them.
  votes: Record<string, number>;
  voters: Record<string, string>;
  tonight: string | null;
  said: string;
};

export type DinnerPerson = { member_id: string; diet: string; dislikes: string; favourites: string; minutes: number };
export type DinnerSetup = { people: DinnerPerson[]; cooks: Record<string, string>; staples: string[] };

export type DisplayMember = { id: string; name: string; color: string | null; is_group: boolean; own_calendar?: boolean; does_chores?: boolean };

export type DisplayEvent = {
  id: string;
  member_id: string;
  title: string;
  all_day: boolean;
  // YYYY-MM-DD (end exclusive) when all_day, else an ISO instant.
  start: string;
  end: string;
  block: Block | null;
  // The status tag this all-day event puts on the day (newer GVAS).
  tag?: string | null;
  // Google's location and description; shown only in the tapped event's card.
  location?: string;
  notes?: string;
  // The screen may edit or delete it (Family and allowed calendars), by its Google id.
  editable?: boolean;
  ref?: string | null;
};

// A card pinned to the cork board (later a cleaned-up photo of a real card,
// flyer or notice sent in by text).
export type DisplayPin = {
  id: string;
  title: string;
  text: string | null;
  // Who it's for; null means everyone.
  member_id: string | null;
  image_url: string | null;
  pinned_at: string;
  // Last day it shows (YYYY-MM-DD, household zone); null keeps it up.
  show_until: string | null;
};

// One line on a person's sticky pile (a chore, or later a note added by text).
export type DisplayChore = {
  id: string;
  // Null once that person has left the household; such chores aren't shown.
  member_id: string | null;
  text: string;
  // ISO instant it was crossed off; it vanishes at the household's midnight after.
  done_at: string | null;
  // Added on this screen, so the screen may delete it.
  added_here?: boolean;
  // YYYY-MM-DD it is due; dated to-dos go in the side column's Due soon, not on a sticky.
  due_on?: string | null;
  // A house job from Oma's list (Due soon only); its id is "house:<key>".
  house?: boolean;
  // A house job's who and rough cost, like "Pro (Plumber), $250-500".
  line?: string;
};

// Fetched and cached by GVAS (Open-Meteo); degrees F, rain = chance in percent.
// A recurring chore due today, for the side column (who has it was decided
// at the start of the day; `note` says why, e.g. "Cam is working").
export type DisplayRoutine = {
  id: string;
  member_id: string | null;
  text: string;
  note: string;
  done_at: string | null;
};

export type WeatherIcon = "clear" | "partly" | "cloudy" | "fog" | "rain" | "snow" | "storm";
export type DisplayWeather = {
  place: string;
  temp: number;
  condition: string;
  icon: WeatherIcon;
  is_day: boolean;
  // Today and tomorrow, hour by hour (ISO instants).
  hours: { at: string; temp: number; rain: number; condition: string; icon: WeatherIcon }[];
  days: { day: string; high: number; low: number; rain: number; condition: string; icon: WeatherIcon; sunrise?: string | null; sunset?: string | null }[];
};

export type DisplayData = {
  time_zone: string;
  members: DisplayMember[];
  events: DisplayEvent[];
  // Outer to inner.
  rings: { member_id: string; block: Block }[];
  synced_at: string | null;
  stale: boolean;
  needs_reconnect: boolean;
  // Absent until GVAS sends them; the screen hides the board and chores then.
  pins?: DisplayPin[];
  chores?: DisplayChore[];
  // Pictures texted to Oma; board cards first, then the shelf.
  cards?: DisplayCard[];
  // Stickers texted in (cut-out pictures), kept in the tray's Ours tab, newest first.
  my_stickers?: MySticker[];
  // Ours' category tabs in order (Other always among them).
  sticker_categories?: string[];
  // Birthdays and anniversaries Oma added that have a Google date in this range
  // (those Google events are left out of `events`).
  yearly?: Yearly[];
  // Stickers on calendar days (Oma's own, never in Google); year null is every year.
  day_stickers?: DaySticker[];
  routines?: DisplayRoutine[];
  weather?: DisplayWeather | null;
  // Status tags, outer to inner, and this screen's own settings.
  tags?: StatusTag[];
  screen?: ScreenValues;
  // Where cork-board items were moved to, shared by every screen of the household.
  // order: items tapped to the front, front-most last.
  // stickers: "k-…" key -> a drawing's name, an emoji or "mine:<id>" (texted in), turned by `turn` degrees (spot in boxes).
  // removed: stickers taken down in the last 30 days (Recently removed), to put back where they were.
  layout?: { boxes: Record<string, BoardBox>; order?: string[]; stickers?: Record<string, BoardSticker>; removed?: Record<string, RemovedSticker> };
  // Recently removed cards (30 days), newest first.
  removed_cards?: RemovedCard[];
  // Kitchen timers counting down or ringing, soonest first.
  timers?: DisplayTimer[];
  // Who a timer can be for (texted when it ends); only when timer texts are on.
  timer_people?: TimerPerson[];
  // The shared grocery list: open lines, then today's checked ones.
  groceries?: DisplayGrocery[];
  // Cam's flight today, set by text (after YES) or typed in the plane panel.
  flight?: DisplayFlight | null;
  // Oma's morning summary, from 7 AM until noon.
  morning?: string | null;
  // Today's dinner vote, or what's for dinner once it's decided.
  dinner?: DisplayDinner | null;
  // House jobs for Due soon: this week's, then safety and watch-list ones due.
  house?: DisplayHouseRow[];
  sample?: boolean;
};

export type DisplayHouseRow = { key: string; name: string; due_on: string; done: boolean; line?: string };

export type DisplayFlight = { callsign: string; day: string };

// timezone is the airport's own (like "America/New_York"), when FlightAware gave it.
export type FlightAirport = { code: string; name: string; city: string; latitude: number; longitude: number; timezone?: string | null };
// FlightAware's route for today's flight, asked for only when the plane panel opens.
export type FlightRoute = {
  status: "connected" | "key not accepted" | "not set up";
  note: string | null;
  origin: FlightAirport | null;
  destination: FlightAirport | null;
  departed_at: string | null;
  // Before it leaves: takeoff time, else gate departure (older routes: missing).
  leaves_at?: string | null;
  flightaware_eta: string | null;
  updated_at: string | null;
  // Worked out from the free position when estimated, else FlightAware's.
  eta: string | null;
  percent: number | null;
  estimated: boolean;
  landed: boolean;
  // After landing: the plane's next planned leg (the plane's, maybe not Cam's); older GVAS: absent.
  next_leg?: NextLeg | null;
};

export type NextLeg = { id: string; ident: string; origin: string; destination: string; leaves_at: string; timezone: string | null };

// Takes a "This plane next" leg off the plane panel for good.
export async function hideNextLegCall(key: string, id: string): Promise<boolean> {
  if (!gvasEnv.apiUrl) return false;
  try {
    const res = await fetch(`${gvasEnv.apiUrl}/v1/household/display/flight/next/hide`, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function flightRouteCall(key: string): Promise<{ ok: true; data: FlightRoute } | { ok: false; status: number }> {
  if (!gvasEnv.apiUrl) return { ok: false, status: 503 };
  try {
    const res = await fetch(`${gvasEnv.apiUrl}/v1/household/display/flight/route`, { headers: { Authorization: `Bearer ${key}` }, cache: "no-store", signal: AbortSignal.timeout(40_000) });
    if (!res.ok) return { ok: false, status: res.status === 401 ? 401 : 503 };
    return { ok: true, data: (await res.json()) as FlightRoute };
  } catch {
    return { ok: false, status: 503 };
  }
}

// Where the plane is, from free OpenSky data; found is false while it can't be seen.
export type LiveFlight = {
  flight: DisplayFlight | null;
  found: boolean;
  // False when no free flight tracker answered (older GVAS: absent).
  reachable?: boolean;
  // The names the plane was looked for under when it wasn't found (older GVAS: absent).
  tried?: string[];
  airborne: boolean;
  altitude_ft: number | null;
  speed_kt: number | null;
  heading: number | null;
  latitude: number | null;
  longitude: number | null;
  seen_at: string | null;
};

export type DisplayGrocery = { id: string; text: string; done_at: string | null };

export type DisplayTimer = { id: string; label: string; seconds: number; ends_at: string };

// texts: this person said YES to Oma's texts, so a timer can text them.
export type TimerPerson = { id: string; name: string; texts: boolean };

// Left, top, width, height as fractions of the cork board.
export type BoardBox = [number, number, number, number];
export type BoardSticker = { kind: string; turn: number };
export type RemovedSticker = BoardSticker & { box: BoardBox; at: string };

// category: its Ours tab (one of DisplayData.sticker_categories; absent from an older GVAS).
export type MySticker = { id: string; title: string; width: number; height: number; category?: string };
// repeat "month": on `day` of every month from year/month (the last day in shorter months);
// "year" (year null): every year; skips: days a repeating one was taken off just that day.
// looks: how it sits on a day in the Day view's sticker zone: turn in degrees, size a share
// of the biggest that fits, x/y 0-1 across the room left (none: its usual spot).
// nx/ny: Month and Week nudge it from the box corner (shares of its biggest there).
export type DayLook = { turn: number; size: number; x?: number | null; y?: number | null; nx?: number | null; ny?: number | null };
// every_look: a repeating one's look on its days without their own.
export type DaySticker = { id: string; year: number | null; month: number; day: number; kind: string; repeat?: "month" | "year" | null; skips?: string[]; looks?: Record<string, DayLook>; every_look?: DayLook | null };

// Puts a sticker on a calendar day (GVAS refuses a third on one day, saying why).
export async function putDaySticker(key: string, body: { day: string; kind: string; every_year: boolean; every_month: boolean }): Promise<{ status: number; sticker?: DaySticker; error?: string }> {
  if (!gvasEnv.apiUrl) return { status: 503 };
  try {
    const res = await fetch(`${gvasEnv.apiUrl}/v1/household/display/day-stickers`, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    if (res.ok) return { status: 201, sticker: (await res.json()) as DaySticker };
    const said = (await res.json().catch(() => ({}))) as { detail?: unknown };
    return { status: res.status === 422 ? 422 : res.status === 401 ? 401 : 503, error: res.status === 422 && typeof said.detail === "string" ? said.detail : undefined };
  } catch {
    return { status: 503 };
  }
}

// Saves how a sticker sits on one day (turned and sized); `every`: a repeating
// one's turn and size on all its days.
export async function setDayStickerLook(key: string, id: string, body: { day: string; every: boolean } & Partial<DayLook>): Promise<boolean> {
  if (!gvasEnv.apiUrl) return false;
  try {
    const res = await fetch(`${gvasEnv.apiUrl}/v1/household/display/day-stickers/${encodeURIComponent(id)}/look`, {
      method: "PUT",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

// Takes a sticker off its day (every time, for one that repeats, unless `only` names the one day).
export async function takeDownDaySticker(key: string, id: string, only?: string): Promise<boolean> {
  if (!gvasEnv.apiUrl) return false;
  try {
    const just = only ? `?only=${encodeURIComponent(only)}` : "";
    const res = await fetch(`${gvasEnv.apiUrl}/v1/household/display/day-stickers/${encodeURIComponent(id)}${just}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${key}` },
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

// The sticker a birthday's or anniversary's label shows (null: the cake or heart again).
export async function setYearlySticker(key: string, id: string, kind: string | null): Promise<boolean> {
  if (!gvasEnv.apiUrl) return false;
  try {
    const res = await fetch(`${gvasEnv.apiUrl}/v1/household/display/yearly/${encodeURIComponent(id)}/sticker`, {
      method: "PUT",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ kind }),
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

// A texted-in sticker's transparent PNG (also once it's out of Ours: board copies stay up).
export async function fetchMySticker(key: string, id: string, size: "full" | "board" | "thumb" = "full"): Promise<Response | null> {
  if (!gvasEnv.apiUrl) return null;
  try {
    const res = await fetch(`${gvasEnv.apiUrl}/v1/household/display/stickers/${encodeURIComponent(id)}?size=${size}`, {
      headers: { Authorization: `Bearer ${key}` },
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
    return res.ok ? res : null;
  } catch {
    return null;
  }
}

// Takes a sticker out of Ours; copies on the board stay up.
export async function removeMySticker(key: string, id: string): Promise<boolean> {
  if (!gvasEnv.apiUrl) return false;
  try {
    const res = await fetch(`${gvasEnv.apiUrl}/v1/household/display/stickers/${encodeURIComponent(id)}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${key}` },
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

// Moves an Ours sticker to another tab (a new name adds that tab).
export async function setMyStickerCategory(key: string, id: string, category: string): Promise<boolean> {
  if (!gvasEnv.apiUrl) return false;
  try {
    const res = await fetch(`${gvasEnv.apiUrl}/v1/household/display/stickers/${encodeURIComponent(id)}/category`, {
      method: "PUT",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ category }),
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export type CategoryChange = { action: "add" | "rename" | "drop"; category: string; new_name?: string };

// Adds, renames or drops one of Ours' tabs (a dropped tab's stickers go to Other); the tabs after.
export async function changeStickerCategories(key: string, change: CategoryChange): Promise<string[] | null> {
  if (!gvasEnv.apiUrl) return null;
  try {
    const res = await fetch(`${gvasEnv.apiUrl}/v1/household/display/sticker-categories`, {
      method: "PUT",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify(change),
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    return res.ok ? ((await res.json()) as string[]) : null;
  } catch {
    return null;
  }
}

// Save where everything on the cork board sits (replaces the whole arrangement).
// Stickers off the Pinboard one by one, the rest of the board left as it is.
export async function takeDownBoardStickers(key: string, gone: string[]): Promise<boolean> {
  if (!gvasEnv.apiUrl) return false;
  try {
    const done = await Promise.all(
      gone.map((k) =>
        fetch(`${gvasEnv.apiUrl}/v1/household/display/board/stickers/${encodeURIComponent(k)}`, {
          method: "DELETE",
          headers: { Authorization: `Bearer ${key}` },
          cache: "no-store",
          signal: AbortSignal.timeout(10_000),
        }).then((res) => res.ok),
      ),
    );
    return done.every(Boolean);
  } catch {
    return false;
  }
}

// A sticker from Recently removed back on the Pinboard where it was.
export async function putBackBoardSticker(key: string, sticker: string): Promise<{ ok: boolean; status: number; error?: string }> {
  if (!gvasEnv.apiUrl) return { ok: false, status: 503 };
  try {
    const res = await fetch(`${gvasEnv.apiUrl}/v1/household/display/board/stickers/${encodeURIComponent(sticker)}/back`, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}` },
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    if (res.ok) return { ok: true, status: 200 };
    const body = (await res.json().catch(() => ({}))) as { detail?: unknown };
    return { ok: false, status: res.status, error: typeof body.detail === "string" ? body.detail : undefined };
  } catch {
    return { ok: false, status: 503 };
  }
}

// Recently removed emptied: its stickers and cards are gone for good.
export async function emptyRemoved(key: string): Promise<boolean> {
  if (!gvasEnv.apiUrl) return false;
  try {
    const res = await fetch(`${gvasEnv.apiUrl}/v1/household/display/board/removed`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${key}` },
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function saveBoardLayout(key: string, boxes: Record<string, BoardBox>, order: string[] = [], stickers?: Record<string, BoardSticker>, gone: string[] = []): Promise<boolean> {
  if (!gvasEnv.apiUrl) return false;
  try {
    const res = await fetch(`${gvasEnv.apiUrl}/v1/household/display/board/layout`, {
      method: "PUT",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ boxes, order, ...(stickers && { stickers, gone }) }),
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export type DisplayCard = {
  id: string;
  member_id: string | null;
  kind: "photo" | "invite" | "mail" | "doc";
  title: string;
  note: string;
  has_image: boolean;
  width: number;
  height: number;
  event_day: string | null;
  pinned: boolean;
  on_shelf: boolean;
  created_at: string;
  // The picture on the card's back (a flyer's other side), fetched like the card's.
  back?: string | null;
  // Cut to the paper's own corners: pinned up as just the paper, no photo frame.
  paper?: boolean;
};

export type RemovedCard = DisplayCard & { down_at: string };

export type CardAction = "pin" | "unpin" | "delete" | "undelete" | "shelve" | "board";

// Pin, unpin, take down or bring back a picture card for the paired screen.
export async function cardAction(key: string, id: string, action: CardAction): Promise<{ ok: true; data: DisplayCard } | { ok: false; status: number; error: string }> {
  if (!gvasEnv.apiUrl) return { ok: false, status: 503, error: "Not set up." };
  try {
    const res = await fetch(`${gvasEnv.apiUrl}/v1/household/display/pictures/${encodeURIComponent(id)}/${action}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}` },
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    if (res.ok) return { ok: true, data: (await res.json()) as DisplayCard };
    let error = "Couldn't save, try again.";
    if (res.status === 422) {
      const detail = ((await res.json().catch(() => ({}))) as { detail?: unknown }).detail;
      if (typeof detail === "string") error = detail;
    }
    return { ok: false, status: res.status === 401 ? 401 : res.status === 422 ? 422 : 503, error };
  } catch {
    return { ok: false, status: 503, error: "Couldn't save, try again." };
  }
}

// The cleaned picture for a card; only the paired screen's key can get it.
export async function fetchPicture(key: string, id: string, size: "small" | "large"): Promise<Response | null> {
  if (!gvasEnv.apiUrl) return null;
  try {
    const res = await fetch(`${gvasEnv.apiUrl}/v1/household/display/pictures/${encodeURIComponent(id)}/${size}`, {
      headers: { Authorization: `Bearer ${key}` },
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
    return res.ok ? res : null;
  } catch {
    return null;
  }
}

export type ChoreSaveResult =
  | { ok: true; data: DisplayChore }
  | { ok: false; status: "unauthorized" | "unavailable" };

export type DisplayResult =
  | { ok: true; data: DisplayData }
  | { ok: false; status: "unauthorized" | "unavailable" | "bad_range" };

const DAY = /^\d{4}-\d{2}-\d{2}$/;

export function validRange(start: string | null, end: string | null): boolean {
  return !!start && !!end && DAY.test(start) && DAY.test(end) && start < end;
}

export async function fetchDisplay(key: string, start: string, end: string): Promise<DisplayResult> {
  if (!gvasEnv.apiUrl) return { ok: false, status: "unavailable" };
  const url = `${gvasEnv.apiUrl}/v1/household/display?start=${start}&end=${end}`;
  try {
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${key}` },
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    if (res.status === 401) return { ok: false, status: "unauthorized" };
    if (res.status === 422) return { ok: false, status: "bad_range" };
    if (!res.ok) return { ok: false, status: "unavailable" };
    return { ok: true, data: (await res.json()) as DisplayData };
  } catch {
    return { ok: false, status: "unavailable" };
  }
}

export type TodoAddResult = { ok: true; data: DisplayChore } | { ok: false; status: "unauthorized" | "invalid" | "busy" | "unavailable" };

// Adds a one-time to-do to a person's sticky from the paired screen.
export async function addTodo(key: string, memberId: string, text: string, dueOn: string | null = null): Promise<TodoAddResult> {
  if (!gvasEnv.apiUrl) return { ok: false, status: "unavailable" };
  try {
    const res = await fetch(`${gvasEnv.apiUrl}/v1/household/display/chores`, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ member_id: memberId, text, ...(dueOn ? { due_on: dueOn } : {}) }),
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    if (res.status === 401) return { ok: false, status: "unauthorized" };
    if (res.status === 422) return { ok: false, status: "invalid" };
    if (res.status === 429) return { ok: false, status: "busy" };
    if (!res.ok) return { ok: false, status: "unavailable" };
    const body = (await res.json()) as Partial<Record<keyof DisplayChore, unknown>>;
    const str = (v: unknown) => (typeof v === "string" ? v : null);
    return { ok: true, data: { id: str(body.id) ?? "", member_id: str(body.member_id), text: str(body.text) ?? text, done_at: null, added_here: true, due_on: str(body.due_on) } };
  } catch {
    return { ok: false, status: "unavailable" };
  }
}

// Deletes a to-do this screen added (GVAS refuses texted ones).
export async function deleteTodo(key: string, id: string, edited = false): Promise<"ok" | "unauthorized" | "not_found" | "unavailable"> {
  if (!gvasEnv.apiUrl) return "unavailable";
  try {
    const res = await fetch(`${gvasEnv.apiUrl}/v1/household/display/chores/${encodeURIComponent(id)}${edited ? "?edited=true" : ""}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${key}` },
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    if (res.status === 401) return "unauthorized";
    if (res.status === 404) return "not_found";
    return res.ok ? "ok" : "unavailable";
  } catch {
    return "unavailable";
  }
}

// The sticky's edit mode rewrites a line.
export async function renameTodo(key: string, id: string, text: string): Promise<{ ok: true; data: DisplayChore } | { ok: false; status: number }> {
  if (!gvasEnv.apiUrl) return { ok: false, status: 503 };
  try {
    const res = await fetch(`${gvasEnv.apiUrl}/v1/household/display/chores/${encodeURIComponent(id)}`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ text }),
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) return { ok: false, status: res.status };
    return { ok: true, data: (await res.json()) as DisplayChore };
  } catch {
    return { ok: false, status: 503 };
  }
}

export type AddedEvent = { id: string; calendar: string; title: string; when: string; undo_until: string };
export type NewEvent = { title: string; day: string; time: string | null; minutes: number; member_id: string | null; location?: string; notes?: string };

// Adds a new event to a family calendar from the paired screen (never edits).
export async function addEvent(key: string, event: NewEvent): Promise<{ ok: true; data: AddedEvent } | { ok: false; status: number; error: string }> {
  if (!gvasEnv.apiUrl) return { ok: false, status: 503, error: "Not set up." };
  try {
    const res = await fetch(`${gvasEnv.apiUrl}/v1/household/display/events`, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify(event),
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
    if (res.ok) return { ok: true, data: (await res.json()) as AddedEvent };
    let error = "The calendar didn't take it, so nothing was saved. Your event is still here; try Save again.";
    if (res.status === 429) error = "That's a lot of events; try again later.";
    else if (res.status === 401) error = "This screen's link was turned off, so nothing was saved.";
    else if (res.status === 422) {
      const detail = ((await res.json().catch(() => ({}))) as { detail?: unknown }).detail;
      if (typeof detail === "string") error = detail;
    }
    return { ok: false, status: res.status === 401 ? 401 : res.status === 429 ? 429 : res.status === 422 ? 400 : 503, error };
  } catch {
    return { ok: false, status: 503, error: "Couldn't reach the calendar, try again." };
  }
}

export type ChangedEvent = { member_id: string; ref: string; title: string; day: string; time: string | null; minutes: number; location: string; notes: string };

export async function changeEvent(key: string, event: ChangedEvent): Promise<{ ok: true; data: { when: string } } | { ok: false; status: number; error: string }> {
  if (!gvasEnv.apiUrl) return { ok: false, status: 503, error: "Not set up." };
  try {
    const res = await fetch(`${gvasEnv.apiUrl}/v1/household/display/events/edit`, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify(event),
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
    if (res.ok) return { ok: true, data: (await res.json()) as { when: string } };
    let error = "Couldn't save it, try again.";
    if (res.status === 403) error = "This screen can't change that calendar.";
    else if (res.status === 404) error = "That event is gone from the calendar.";
    else if (res.status === 422) {
      const detail = ((await res.json().catch(() => ({}))) as { detail?: unknown }).detail;
      if (typeof detail === "string") error = detail;
    }
    const status = [401, 403, 404, 429].includes(res.status) ? res.status : res.status === 422 ? 400 : 503;
    return { ok: false, status, error };
  } catch {
    return { ok: false, status: 503, error: "Couldn't reach the calendar, try again." };
  }
}

export async function deleteEvent(key: string, event: { member_id: string; ref: string }): Promise<number> {
  if (!gvasEnv.apiUrl) return 503;
  try {
    const res = await fetch(`${gvasEnv.apiUrl}/v1/household/display/events/delete`, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify(event),
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
    if (res.ok) return 204;
    return [401, 403, 404].includes(res.status) ? res.status : 503;
  } catch {
    return 503;
  }
}

export type StatusCleared = { status: number; undo?: string; title?: string; error?: string };

// Takes a status (an all-day event) off a Family or allowed calendar in Google:
// the whole range, or one day (GVAS shortens or splits it).
export async function clearStatus(key: string, body: { member_id: string; ref: string; day: string | null }): Promise<StatusCleared> {
  if (!gvasEnv.apiUrl) return { status: 503 };
  try {
    const res = await fetch(`${gvasEnv.apiUrl}/v1/household/display/events/clear-status`, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(20_000),
    });
    const json = (await res.json().catch(() => ({}))) as { undo?: unknown; title?: unknown; detail?: unknown };
    if (res.ok && typeof json.undo === "string") return { status: 200, undo: json.undo, title: typeof json.title === "string" ? json.title : "" };
    if (res.status === 422 && typeof json.detail === "string") return { status: 422, error: json.detail };
    return { status: [401, 403, 404, 429].includes(res.status) ? res.status : 503 };
  } catch {
    return { status: 503 };
  }
}

export async function undoClearStatus(key: string, token: string): Promise<number> {
  if (!gvasEnv.apiUrl) return 503;
  try {
    const res = await fetch(`${gvasEnv.apiUrl}/v1/household/display/events/clear-status/${encodeURIComponent(token)}/undo`, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}` },
      cache: "no-store",
      signal: AbortSignal.timeout(20_000),
    });
    if (res.ok) return 204;
    return [401, 404, 422].includes(res.status) ? res.status : 503;
  } catch {
    return 503;
  }
}

export async function undoEvent(key: string, id: string): Promise<number> {
  if (!gvasEnv.apiUrl) return 503;
  try {
    const res = await fetch(`${gvasEnv.apiUrl}/v1/household/display/events/${encodeURIComponent(id)}/undo`, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}` },
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
    return res.status === 204 ? 204 : res.status === 401 ? 401 : res.status === 404 ? 404 : 503;
  } catch {
    return 503;
  }
}

export async function saveChore(key: string, id: string, done: boolean, kind: "chores" | "routines" = "chores"): Promise<ChoreSaveResult> {
  if (!gvasEnv.apiUrl) return { ok: false, status: "unavailable" };
  try {
    const res = await fetch(`${gvasEnv.apiUrl}/v1/household/display/${kind}/${encodeURIComponent(id)}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ done }),
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    if (res.status === 401) return { ok: false, status: "unauthorized" };
    if (!res.ok) return { ok: false, status: "unavailable" };
    // GVAS replies with the whole chore.
    const body = (await res.json()) as Partial<Record<keyof DisplayChore, unknown>>;
    const text = (v: unknown) => (typeof v === "string" ? v : null);
    return {
      ok: true,
      data: { id: text(body.id) ?? id, member_id: text(body.member_id), text: text(body.text) ?? "", done_at: text(body.done_at) },
    };
  } catch {
    return { ok: false, status: "unavailable" };
  }
}

// ---------------------------------------------------------------------------
// Made-up household for previews (GVAS_MOCK=1). Dates follow today.

export function shift(day: string, days: number): string {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function at(day: string, hours: number): string {
  const hour = Math.floor(hours);
  const minute = Math.round((hours - hour) * 60);
  // Sample times are Pacific; -08:00 is close enough for made-up data.
  return `${day}T${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}:00-08:00`;
}

export type PairResult = { ok: true; token: string } | { ok: false; status: "bad_code" | "unavailable" };

// Swaps a short pairing code from setup for this screen's display key.
export async function pairDisplay(code: string): Promise<PairResult> {
  if (!gvasEnv.apiUrl) return { ok: false, status: "unavailable" };
  try {
    const res = await fetch(`${gvasEnv.apiUrl}/v1/household/display/pair`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code }),
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    if (res.status === 404) return { ok: false, status: "bad_code" };
    if (!res.ok) return { ok: false, status: "unavailable" };
    const body = (await res.json()) as { token?: unknown };
    const token = typeof body.token === "string" ? body.token : "";
    return token && token.length <= 128 ? { ok: true, token } : { ok: false, status: "unavailable" };
  } catch {
    return { ok: false, status: "unavailable" };
  }
}

export function sampleDisplay(start: string, end: string, today: string): DisplayData {
  const m = { cam: "m-cam", emily: "m-emily", murphy: "m-murphy", family: "m-family" };
  const week0 = shift(today, -new Date(`${today}T12:00:00Z`).getUTCDay());
  const all: DisplayEvent[] = [];
  let n = 0;
  const allDay = (member: string, title: string, from: string, to: string, block: Block | null) =>
    all.push({ id: `s${n}`, member_id: member, title, all_day: true, start: from, end: to, block, editable: member === m.cam || member === m.family, ref: member === m.cam || member === m.family ? `s${n++}` : (n++, null) });
  const timed = (member: string, title: string, day: string, h: number, h2: number, more: Partial<DisplayEvent> = {}) => {
    const id = `s${n++}`;
    const editable = member === m.cam || member === m.family;
    all.push({ id, member_id: member, title, all_day: false, start: at(day, h), end: at(day, h2), block: null, editable, ref: editable ? id : null, ...more });
  };
  // Cam works every other week (one repeating event in Google).
  for (let w = -6; w <= 8; w += 2) allDay(m.cam, "Working", shift(week0, w * 7 + 1), shift(week0, w * 7 + 6), "working");
  allDay(m.family, "Vacation: Tahoe", shift(week0, 18), shift(week0, 25), "vacation");
  allDay(m.emily, "Vacation: Spa weekend", shift(week0, 17), shift(week0, 20), "vacation");
  allDay(m.cam, "Vacation", shift(week0, 19), shift(week0, 22), "vacation");
  allDay(m.family, "Emily's birthday", shift(week0, 10), shift(week0, 11), null);
  allDay(m.murphy, "Simparica due", today, shift(today, 1), null);
  for (let d = -35; d <= 70; d++) {
    const day = shift(today, d);
    const dow = new Date(`${day}T12:00:00Z`).getUTCDay();
    if (dow === 5) timed(m.family, "Pizza night", day, 18, 19);
    if (dow === 2 || dow === 4) timed(m.murphy, "Walk", day, 16, 17);
  }
  timed(m.cam, "Lunch with Sam", today, 12, 13, { location: "1200 Main St, Concord, CA 94520", notes: "Sam's treat this time." });
  timed(m.cam, "Work call", today, 12.5, 13.5);
  timed(m.family, "Dinner", today, 21.5, 22.5);
  timed(m.emily, "Early run", today, 5.5, 6.5);
  timed(m.emily, "Dentist", shift(today, 1), 16, 17);
  timed(m.murphy, "Vet visit", shift(today, 1), 10, 11);
  timed(m.cam, "Dinner with Sam", shift(week0, 14), 19, 21);
  const startAt = `${start}T00:00:00-08:00`;
  const endAt = `${end}T00:00:00-08:00`;
  const events = all.filter((e) =>
    e.all_day
      ? e.start < end && e.end > start
      : new Date(e.start) < new Date(endAt) && new Date(e.end) > new Date(startAt),
  );
  const pins: DisplayPin[] = [];
  const pin = (member: string | null, title: string, text: string | null, daysAgo: number, until: number | null) =>
    pins.push({
      id: `p${pins.length}`, title, text, member_id: member, image_url: null,
      pinned_at: at(shift(today, -daysAgo), 9), show_until: until === null ? null : shift(today, until),
    });
  pin(m.family, "Maple Street block party", "Saturday, 4 PM at the corner of Maple and 3rd. Bring a dish to share.", 1, 8);
  pin(m.murphy, "Valley Vet reminder", "Rabies booster due next month. Book a visit before the 15th.", 2, 30);
  pin(m.emily, "Book club", "Wednesday at 7 PM at Dana's. Bring the last two chapters.", 3, 6);
  pin(m.family, "Thank-you card from the Riveras", "Thanks so much for feeding our cat while we were away!", 4, null);
  pin(m.cam, "Old flyer", "This one has expired and should not show.", 9, -2);
  const chores: DisplayChore[] = [];
  const chore = (member: string, text: string, done: "today" | "yesterday" | null = null) =>
    chores.push({
      id: `c${chores.length}`, member_id: member, text,
      done_at: done === null ? null : at(done === "today" ? today : shift(today, -1), 10),
    });
  chore(m.cam, "Call the plumber");
  chore(m.cam, "Empty the dishwasher");
  chore(m.cam, "Pick up dry cleaning", "today");
  chore(m.cam, "Take out the trash");
  chore(m.cam, "Old chore, done yesterday", "yesterday");
  chore(m.cam, "Buy Murphy's food");
  chore(m.emily, "Set the table");
  chore(m.emily, "Feed Murphy");
  chore(m.emily, "Fold the laundry");
  chore(m.emily, "Library books back");
  chore(m.emily, "RSVP to Dana");
  chore(m.emily, "Water the plants");
  chore(m.emily, "Call Grandma");
  chore(m.emily, "Order the cake", "today");
  chore(m.family, "Pick a date for the holiday party");
  chore(m.family, "Book Murphy's grooming");
  chores.push({ id: "c-added", member_id: m.cam, text: "Return library books", done_at: null, added_here: true });
  const due = (member: string, text: string, days: number) =>
    chores.push({ id: `d${chores.length}`, member_id: member, text, done_at: null, due_on: shift(today, days) });
  due(m.cam, "Renew the car registration", -2);
  due(m.emily, "Return the permission slip", 1);
  due(m.family, "RSVP for Maya's birthday party", 3);
  due(m.cam, "Pay the water bill", 10);
  due(m.cam, "Renew passports", 30);
  const routines: DisplayRoutine[] = [
    { id: "r0", member_id: m.emily, text: "Take out the trash", note: "Cam is working", done_at: null },
    { id: "r1", member_id: m.cam, text: "Feed Murphy", note: "", done_at: at(today, 8) },
    { id: "r2", member_id: m.emily, text: "Water the plants", note: "", done_at: null },
  ];
  return {
    ...(process.env.OMA_DEMO === "1" ? { flight: { callsign: DEMO_FLIGHT, day: today } } : {}),
    time_zone: "America/Los_Angeles",
    members: [
      { id: m.cam, name: "Cam", color: "#1d6b8f", is_group: false },
      { id: m.emily, name: "Emily", color: "#b8456b", is_group: false, own_calendar: false },
      { id: m.murphy, name: "Murphy", color: "#b7791f", is_group: false, does_chores: false },
      { id: m.family, name: "Family", color: "#3f8f4a", is_group: true },
    ],
    events,
    rings: [
      { member_id: m.family, block: "vacation" },
      { member_id: m.emily, block: "vacation" },
      { member_id: m.cam, block: "vacation" },
      { member_id: m.cam, block: "working" },
    ],
    synced_at: new Date().toISOString(),
    stale: false,
    needs_reconnect: false,
    pins,
    chores,
    routines,
    weather: sampleWeather(today),
    cards: sampleCards(today, m),
    house: [
      { key: "alarm_test", name: "Test the smoke and CO alarms", due_on: today, done: false, line: "DIY, no cost" },
      { key: "hvac_filter", name: "Change the furnace and AC filter", due_on: new Date(Date.parse(`${today}T12:00:00Z`) + 5 * 864e5).toISOString().slice(0, 10), done: false },
    ],
    yearly: [
      { id: "5a0e0000-0000-4000-8000-000000000001", title: "Grandma's birthday", month: 12, day: 12, since: 1950 },
      { id: "5a0e0000-0000-4000-8000-000000000002", title: "Wedding anniversary", month: 12, day: 19, since: 2015 },
    ],
    sample: true,
  };
}

function sampleCards(today: string, m: Record<string, string>): DisplayCard[] {
  const card = (id: string, kind: DisplayCard["kind"], title: string, member: string | null, w: number, h: number, extra: Partial<DisplayCard> = {}): DisplayCard => ({
    id, kind, title, member_id: member, note: "", has_image: true, width: w, height: h,
    event_day: null, pinned: false, on_shelf: false, created_at: `${today}T09:00:00-08:00`, ...extra,
  });
  return [
    card("sample-photo-1", "photo", "Murphy at the beach", m.murphy, 1200, 900),
    card("sample-invite-1", "invite", "Maya's birthday party", m.emily, 900, 1200, { event_day: shift(today, 14), back: "sample-invite-2" }),
    card("sample-photo-2", "photo", "Lake Tahoe trip", m.family, 900, 1200, { pinned: true }),
    card("sample-mail-1", "mail", "Dentist letter", m.cam, 0, 0, { has_image: false, note: "Dentist: cleaning Tue Jan 6, 9 AM" }),
    card("sample-doc-1", "doc", "School calendar", m.family, 900, 1200),
    card("sample-photo-3", "photo", "Pumpkin patch", m.family, 1200, 900, { on_shelf: true }),
  ];
}

function sampleWeather(today: string): DisplayWeather {
  const hours: DisplayWeather["hours"] = [];
  for (let d = 0; d < 2; d++) {
    for (let h = 0; h < 24; h++) {
      const temp = Math.round(46 + 12 * Math.sin(((h - 9) / 24) * 2 * Math.PI));
      const rain = d === 0 && h >= 15 ? Math.min(70, (h - 14) * 12) : 10;
      const icon = rain >= 50 ? "rain" : h >= 12 ? "cloudy" : "partly";
      hours.push({ at: `${shift(today, d)}T${String(h).padStart(2, "0")}:00:00-08:00`, temp, rain, icon, condition: icon === "rain" ? "Rain" : icon === "cloudy" ? "Cloudy" : "Partly cloudy" });
    }
  }
  const days = Array.from({ length: 17 }, (_, i) => {
    const icon = (["clear", "partly", "rain", "cloudy", "clear"] as const)[(i + 3) % 5];
    return { day: shift(today, i - 7), high: 55 + ((i * 3) % 7), low: 39 + ((i * 2) % 5), rain: icon === "rain" ? 70 : 10, icon, condition: icon[0].toUpperCase() + icon.slice(1) };
  });
  return { place: "Concord, California", temp: 52, condition: "Partly cloudy", icon: "partly", is_day: true, hours, days };
}

// Starts a kitchen timer from the paired screen; GVAS keeps its end time.
export async function startTimer(key: string, label: string, seconds: number, textTo: string[] = []): Promise<{ ok: true; data: DisplayTimer } | { ok: false; status: number }> {
  if (!gvasEnv.apiUrl) return { ok: false, status: 503 };
  try {
    const res = await fetch(`${gvasEnv.apiUrl}/v1/household/display/timers`, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify(textTo.length ? { label, seconds, text_to: textTo } : { label, seconds }),
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) return { ok: false, status: [401, 422, 429].includes(res.status) ? res.status : 503 };
    const body = (await res.json()) as Partial<Record<keyof DisplayTimer, unknown>>;
    if (typeof body.id !== "string" || typeof body.ends_at !== "string") return { ok: false, status: 503 };
    return { ok: true, data: { id: body.id, label: typeof body.label === "string" ? body.label : label, seconds: Number(body.seconds) || seconds, ends_at: body.ends_at } };
  } catch {
    return { ok: false, status: 503 };
  }
}

// Stops a kitchen timer, counting down or ringing.
// The timers still counting down or ringing, for the screen's quick check while one runs.
export async function listTimers(key: string): Promise<{ ok: true; data: DisplayTimer[] } | { ok: false; status: number }> {
  if (!gvasEnv.apiUrl) return { ok: false, status: 503 };
  try {
    const res = await fetch(`${gvasEnv.apiUrl}/v1/household/display/timers`, {
      headers: { Authorization: `Bearer ${key}` },
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) return { ok: false, status: res.status === 401 ? 401 : 503 };
    return { ok: true, data: (await res.json()) as DisplayTimer[] };
  } catch {
    return { ok: false, status: 503 };
  }
}

export async function stopTimer(key: string, id: string): Promise<"ok" | "unauthorized" | "unavailable"> {
  if (!gvasEnv.apiUrl) return "unavailable";
  try {
    const res = await fetch(`${gvasEnv.apiUrl}/v1/household/display/timers/${encodeURIComponent(id)}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${key}` },
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    if (res.status === 401) return "unauthorized";
    return res.ok ? "ok" : "unavailable";
  } catch {
    return "unavailable";
  }
}

// The shared grocery list: add ("milk, eggs" is two lines), check off, clear checked.
export async function groceryCall(key: string, path: "" | "clear" | string, body: unknown): Promise<{ ok: true; data: unknown } | { ok: false; status: number }> {
  if (!gvasEnv.apiUrl) return { ok: false, status: 503 };
  try {
    const res = await fetch(`${gvasEnv.apiUrl}/v1/household/display/groceries${path ? `/${encodeURIComponent(path)}` : ""}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify(body ?? {}),
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) return { ok: false, status: [401, 404, 422, 429].includes(res.status) ? res.status : 503 };
    return { ok: true, data: res.status === 204 ? null : await res.json() };
  } catch {
    return { ok: false, status: 503 };
  }
}

// Cam's flight: read where it is, set it (typed in the panel) or clear it.
export async function flightCall(key: string, method: "GET" | "PUT" | "DELETE", body?: { flight: string }): Promise<{ ok: true; data: unknown } | { ok: false; status: number; error?: string }> {
  if (!gvasEnv.apiUrl) return { ok: false, status: 503 };
  try {
    const res = await fetch(`${gvasEnv.apiUrl}/v1/household/display/flight`, {
      method,
      headers: { Authorization: `Bearer ${key}`, ...(body ? { "Content-Type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      cache: "no-store",
      signal: AbortSignal.timeout(25_000),
    });
    if (!res.ok) {
      const detail = res.status === 422 ? ((await res.json().catch(() => null)) as { detail?: unknown } | null)?.detail : undefined;
      return { ok: false, status: [401, 404, 422, 429].includes(res.status) ? res.status : 503, error: typeof detail === "string" ? detail : undefined };
    }
    return { ok: true, data: res.status === 204 ? null : await res.json() };
  } catch {
    return { ok: false, status: 503 };
  }
}

// stream: audio is empty and comes from voiceSay as it's made (GVAS's switch decides).
export type VoiceReply = { heard: string; reply: string; audio: string; stream?: boolean };

// Oma's tap to talk: "" = a recorded clip, "text" = the YES/No buttons, "sample" = Hear it.
export async function voiceCall(key: string, path: "" | "text" | "sample", body: BodyInit, contentType: string): Promise<{ ok: true; data: VoiceReply } | { ok: false; status: number }> {
  if (!gvasEnv.apiUrl) return { ok: false, status: 503 };
  try {
    const res = await fetch(`${gvasEnv.apiUrl}/v1/household/display/voice${path ? `/${path}` : ""}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": contentType, "X-Voice-Stream": "1" },
      body,
      cache: "no-store",
      signal: AbortSignal.timeout(45_000),
    });
    if (!res.ok) return { ok: false, status: [401, 404, 413, 422, 429].includes(res.status) ? res.status : 503 };
    const data = (await res.json()) as Partial<VoiceReply>;
    return { ok: true, data: { heard: String(data.heard ?? ""), reply: String(data.reply ?? ""), audio: String(data.audio ?? ""), stream: data.stream === true } };
  } catch {
    return { ok: false, status: 503 };
  }
}

// Oma's last spoken answer on this screen: raw PCM as it's made, or whole (JSON, base64 MP3).
export async function voiceSay(key: string, whole: boolean): Promise<Response | null> {
  if (!gvasEnv.apiUrl) return null;
  return fetch(`${gvasEnv.apiUrl}/v1/household/display/voice/say`, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ whole }),
    cache: "no-store",
    signal: AbortSignal.timeout(45_000),
  }).catch(() => null);
}

// Dinner: a vote tapped on the screen, or the one-time setup from Settings.
export async function dinnerCall(key: string, method: "GET" | "POST" | "PUT", path: "vote" | "setup", body?: unknown): Promise<{ ok: true; data: unknown } | { ok: false; status: number }> {
  if (!gvasEnv.apiUrl) return { ok: false, status: 503 };
  try {
    const res = await fetch(`${gvasEnv.apiUrl}/v1/household/display/dinner/${path}`, {
      method,
      headers: { Authorization: `Bearer ${key}`, ...(body === undefined ? {} : { "Content-Type": "application/json" }) },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) return { ok: false, status: [401, 403, 404, 409, 422].includes(res.status) ? res.status : 503 };
    return { ok: true, data: await res.json() };
  } catch {
    return { ok: false, status: 503 };
  }
}
