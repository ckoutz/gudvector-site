// Counter display (household calendar) client. Server-side only: the display
// key lives in an httpOnly cookie and is sent to GVAS as a Bearer token.

import { gvasEnv } from "@/lib/gvas";

export const DISPLAY_COOKIE = "gv_display";

export type Block = "vacation" | "working";

export type DisplayMember = { id: string; name: string; color: string | null; is_group: boolean };

export type DisplayEvent = {
  id: string;
  member_id: string;
  title: string;
  all_day: boolean;
  // YYYY-MM-DD (end exclusive) when all_day, else an ISO instant.
  start: string;
  end: string;
  block: Block | null;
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
  sample?: boolean;
};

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

// ---------------------------------------------------------------------------
// Made-up household for previews (GVAS_MOCK=1). Dates follow today.

function shift(day: string, days: number): string {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function at(day: string, hours: number): string {
  const hour = Math.floor(hours);
  const minute = Math.round((hours - hour) * 60);
  // Sample times are Pacific; -08:00 is close enough for made-up data.
  return `${day}T${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}:00-08:00`;
}

export function sampleDisplay(start: string, end: string, today: string): DisplayData {
  const m = { cam: "m-cam", emily: "m-emily", murphy: "m-murphy", family: "m-family" };
  const week0 = shift(today, -new Date(`${today}T12:00:00Z`).getUTCDay());
  const all: DisplayEvent[] = [];
  let n = 0;
  const allDay = (member: string, title: string, from: string, to: string, block: Block | null) =>
    all.push({ id: `s${n++}`, member_id: member, title, all_day: true, start: from, end: to, block });
  const timed = (member: string, title: string, day: string, h: number, h2: number) =>
    all.push({ id: `s${n++}`, member_id: member, title, all_day: false, start: at(day, h), end: at(day, h2), block: null });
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
  timed(m.cam, "Lunch with Sam", today, 12, 13);
  timed(m.cam, "Work call", today, 12.5, 13.5);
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
  return {
    time_zone: "America/Los_Angeles",
    members: [
      { id: m.cam, name: "Cam", color: "#1d6b8f", is_group: false },
      { id: m.emily, name: "Emily", color: "#b8456b", is_group: false },
      { id: m.murphy, name: "Murphy", color: "#b7791f", is_group: false },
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
    sample: true,
  };
}
