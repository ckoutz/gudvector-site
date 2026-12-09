// Counter screen Settings client (server-side only, like household.ts): how
// one paired screen looks and sounds, its status tags and person colours.
// Nothing here reaches accounts, keys, texts, calendars or pairing.

import { gvasEnv } from "@/lib/gvas";
import type { DisplayMember } from "@/lib/household";

export type ScreenValues = {
  // auto: night between night_from and night_to ("HH:MM"); sunset: sunset to sunrise.
  night: "auto" | "sunset" | "on" | "off";
  night_from?: string;
  night_to?: string;
  dim: boolean;
  text: "s" | "m" | "l";
  boxes: { chores: boolean; due: boolean; coming: boolean; oma: boolean };
  view: "day" | "week" | "month" | "board";
  week_start: "sun" | "mon";
  clock: "12" | "24";
  saver: boolean;
  idle?: "photos" | "board" | "day" | "week" | "month";
  saver_minutes: number;
  units: "f" | "c";
  voice: string;
  volume: number;
};

export const SCREEN_DEFAULTS: ScreenValues = {
  night: "auto", night_from: "21:00", night_to: "06:00", dim: true, text: "m", boxes: { chores: true, due: true, coming: true, oma: true },
  view: "day", week_start: "sun", clock: "12", saver: false, idle: "photos", saver_minutes: 10, units: "f",
  voice: "", volume: 80,
};

// A status tag: an all-day event whose title starts with `trigger` rings and
// fills the day of `member_id` (null: everyone's).
export type StatusTag = { id: string; name: string; trigger: string; member_id: string | null; color: string; enabled: boolean; away: boolean };
export type TagInput = Omit<StatusTag, "id">;

export type ScreenSettings = {
  values: ScreenValues;
  tags: StatusTag[];
  members: DisplayMember[];
  // Day-mode hex to colour name.
  palette: Record<string, string>;
  changes: { at: string; by: string; what: string }[];
  // Whether Oma asks Yes before small changes by text (Off: she just does them, with undo).
  ask_yes?: boolean;
  // Oma's 7 AM text and her own nudges to Cam; On unless turned off.
  morning_texts?: boolean;
};

export type SettingsResult = { ok: true; data: ScreenSettings } | { ok: false; status: number; error: string };

async function call(key: string, path: string, method: string, body?: unknown): Promise<SettingsResult> {
  if (!gvasEnv.apiUrl) return { ok: false, status: 503, error: "Settings aren't reachable right now." };
  try {
    const res = await fetch(`${gvasEnv.apiUrl}/v1/household/display/settings${path}`, {
      method,
      headers: { Authorization: `Bearer ${key}`, ...(body ? { "Content-Type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    if (res.ok) return { ok: true, data: (await res.json()) as ScreenSettings };
    let error = res.status === 429 ? "Too many changes; try again later." : "That didn't save.";
    if (res.status === 422 || res.status === 503) {
      const detail = ((await res.json().catch(() => null)) as { detail?: unknown } | null)?.detail;
      if (typeof detail === "string") error = detail;
    }
    return { ok: false, status: res.status, error };
  } catch {
    return { ok: false, status: 503, error: "Settings aren't reachable right now." };
  }
}

export const fetchSettings = (key: string) => call(key, "", "GET");
export const saveValues = (key: string, values: ScreenValues) => call(key, "", "PUT", values);
export const addTag = (key: string, tag: TagInput) => call(key, "/tags", "POST", tag);
export const editTag = (key: string, id: string, tag: TagInput) => call(key, `/tags/${encodeURIComponent(id)}`, "PUT", tag);
export const deleteTag = (key: string, id: string) => call(key, `/tags/${encodeURIComponent(id)}`, "DELETE");
export const setAskYes = (key: string, on: boolean) => call(key, "/ask-yes", "PUT", { on });
export const setMorningTexts = (key: string, on: boolean) => call(key, "/morning-texts", "PUT", { on });
export const setColor = (key: string, memberId: string, color: string) => call(key, `/colors/${encodeURIComponent(memberId)}`, "PUT", { color });

// Oma's house jobs (the House page in Settings). General guidance, kept in Oma's own data.
export type HouseJob = {
  key: string; name: string; group: string; on: boolean; every_months: number; usual_months: number;
  typical: string; reason: string; source: string; one_time_fix: boolean; hint: string;
  last_done: string | null; done_by: string; fixed: boolean | null; due_on: string | null;
  snoozed_until: string | null; state: string;
  // How it's done, rough cost (materials only and hired), who (DIY or which licensed pro).
  how?: string; diy_cost?: string; hired_cost?: string; cost?: string; who?: string; line?: string;
  // Possible lead or asbestos (pre-1978 house); from the Jan 2025 reports.
  lead?: boolean; report?: boolean;
  // The trade Oma can look up local pros for ("" for DIY jobs) and a request he sends himself.
  trade?: string; draft?: string;
};
// What Cam told Oma about the house (kept in Oma's own data).
export type HouseProfile = {
  zip: string; kind: string; built: number | null; basement: boolean | null; garage: string;
  appliances: string[]; diy: "none" | "some" | "handy"; costs: "both" | "diy" | "hired"; notes: string; saved: boolean;
};
export type HousePro = { name: string; website: string; phone: string; license: string; why: string };
export type HousePros = { trade: string; name: string; license: string; check: string; near: string; found_on: string; pros: HousePro[] };
export type HouseData = {
  on: boolean; day: number; days: string[]; caveat: string; old_house: string; groups: Record<string, string>; jobs: HouseJob[];
  profile?: HouseProfile; rough?: string; lead_note?: string; reliability?: string; can_find_pros?: boolean; pros?: Record<string, HousePros>;
};
export type HouseResult = { ok: true; data: HouseData } | { ok: false; status: number; error: string };

async function houseCall(key: string, path: string, method: string, body?: unknown, wait = 10_000): Promise<HouseResult> {
  if (!gvasEnv.apiUrl) return { ok: false, status: 503, error: "House jobs aren't reachable right now." };
  try {
    const res = await fetch(`${gvasEnv.apiUrl}/v1/household/display/house${path}`, {
      method,
      headers: { Authorization: `Bearer ${key}`, ...(body ? { "Content-Type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      cache: "no-store",
      signal: AbortSignal.timeout(wait),
    });
    if (res.ok) return { ok: true, data: (await res.json()) as HouseData };
    let error = res.status === 429 ? "Too many changes; try again later." : "That didn't save.";
    if (res.status === 422 || res.status === 503) {
      const detail = ((await res.json().catch(() => null)) as { detail?: unknown } | null)?.detail;
      if (typeof detail === "string") error = detail;
    }
    return { ok: false, status: res.status, error };
  } catch {
    return { ok: false, status: 503, error: "House jobs aren't reachable right now." };
  }
}

export const fetchHouse = (key: string) => houseCall(key, "", "GET");
export const saveHouse = (key: string, body: { on?: boolean; day?: number }) => houseCall(key, "", "PUT", body);
export const saveHouseJob = (key: string, job: string, body: { on?: boolean; every_months?: number; last_done?: string; clear_done?: boolean; fixed?: boolean }) =>
  houseCall(key, `/${encodeURIComponent(job)}`, "PUT", body);
export const saveHouseProfile = (key: string, body: Omit<HouseProfile, "saved">) => houseCall(key, "/profile", "PUT", body);
// A read-only web lookup (about 20 seconds); nobody is contacted.
export const findHousePros = (key: string, job: string, again: boolean) =>
  houseCall(key, `/${encodeURIComponent(job)}/pros${again ? "?again=true" : ""}`, "POST", undefined, 100_000);

export async function tickHouseJob(key: string, job: string, done: boolean): Promise<{ ok: true; done: boolean } | { ok: false; status: number }> {
  if (!gvasEnv.apiUrl) return { ok: false, status: 503 };
  try {
    const res = await fetch(`${gvasEnv.apiUrl}/v1/household/display/house/${encodeURIComponent(job)}/done`, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ done }),
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) return { ok: false, status: res.status };
    return { ok: true, done: ((await res.json()) as { done: boolean }).done };
  } catch {
    return { ok: false, status: 503 };
  }
}

const SAMPLE_JOB = { on: true, one_time_fix: false, hint: "", last_done: null, done_by: "", fixed: null, snoozed_until: null };
export const SAMPLE_HOUSE: HouseData = {
  on: true, day: 5, days: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"],
  caveat: "General guidance, not professional advice. When in doubt, ask a licensed pro.",
  old_house: "A house built around 1950 may have lead in old paint and asbestos in some materials. Have them tested before sanding, scraping or tearing anything out.",
  groups: { safety: "Safety", watch: "Watch list (Jan 2025 inspection)", cleaning: "Cleaning and everyday upkeep" },
  profile: { zip: "94518", kind: "1-story ranch", built: 1950, basement: false, garage: "1-car garage", appliances: ["central AC", "gas water heater", "gas range"], diy: "some", costs: "both", notes: "", saved: true },
  rough: "Rough 2026 Concord-area estimates, not quotes.",
  lead_note: "House is pre-1978: test for lead and asbestos first (a kit or a lab), and use an EPA lead-safe (RRP) certified firm.",
  reliability: "Names to check, not recommendations: from a web search of public listings. I couldn't confirm a license is active, insurance, or reviews.",
  can_find_pros: true,
  pros: { plumber: { trade: "plumber", name: "Plumber", license: "CSLB C-36 (plumbing)", check: "https://www.cslb.ca.gov/OnlineServices/CheckLicenseII/CheckLicense.aspx", near: "Concord, CA 94518", found_on: "2026-12-09", pros: [
    { name: "Sample Plumbing", website: "https://example.com", phone: "(925) 555-0100", license: "123456", why: "C-36 license shown on its site; based in Concord" },
  ] } },
  jobs: [
    { ...SAMPLE_JOB, key: "co_alarms_install", name: "Put in carbon monoxide alarms", group: "safety", every_months: 0, usual_months: 0, typical: "Once", one_time_fix: true, reason: "The inspector found none, and the furnace and water heater burn gas.", source: "Jan 2025 inspection", due_on: null, state: "ask", report: true, how: "Buy plug-in or 10-year sealed CO alarms; put one outside each sleeping area and one per floor; press test.", diy_cost: "$25-50 each", hired_cost: "$150-300 hardwired", cost: "materials $25-50 each; hired $150-300 hardwired", who: "DIY, or a pro: Electrician (CSLB C-10 (electrical))", line: "DIY $25-50 each, or hired $150-300 hardwired", trade: "electrician", draft: "Hi, I'm looking for a quote: put in carbon monoxide alarms at our 1-story ranch, built about 1950, in Concord, CA 94518. Could you send a written, itemized quote, your CSLB license number and proof of insurance? Thanks, Cameron" },
    { ...SAMPLE_JOB, key: "tub_drain", name: "Fix the primary tub drain leak and corrosion", group: "watch", every_months: 3, usual_months: 3, typical: "Once", one_time_fix: true, fixed: false, reason: "The inspector found a leak and corrosion at the primary tub drain.", source: "Jan 2025 inspection", due_on: null, state: "due", report: true, lead: true, how: "A plumber replaces the corroded drain and overflow from the access panel, or by opening the wall if there isn't one.", diy_cost: "$40-80 parts", hired_cost: "$300-900", cost: "materials $40-80 parts; hired $300-900", who: "Pro: Plumber (CSLB C-36 (plumbing))", line: "Pro (Plumber), $300-900; DIY $40-80 parts. Pre-1978 house: test for lead and asbestos first.", trade: "plumber", draft: "Hi, I'm looking for a quote: fix the primary tub drain leak and corrosion at our 1-story ranch, built about 1950, in Concord, CA 94518. Could you send a written, itemized quote, your CSLB license number and proof of insurance? It's a pre-1978 house, so please confirm you're EPA lead-safe (RRP) certified. Thanks, Cameron" },
    { ...SAMPLE_JOB, key: "alarm_test", name: "Test the smoke and CO alarms", group: "safety", every_months: 1, usual_months: 1, typical: "Every month", reason: "A press of the test button shows the alarm and battery still work.", source: "NFPA; US Fire Administration", due_on: null, state: "ask" },
    { ...SAMPLE_JOB, key: "sewer_clear", name: "Have the sewer line cleared of roots", group: "watch", every_months: 12, usual_months: 12, typical: "Every 6 to 12 months", reason: "Roots grow back into the old clay pipe and can back it up.", source: "Jan 2025 sewer report", last_done: "2026-03-01", done_by: "Roto-Rooter", due_on: "2027-03-01", state: "ok" },
    { ...SAMPLE_JOB, key: "dishwasher_filter", name: "Clean the dishwasher filter", group: "cleaning", every_months: 1, usual_months: 1, typical: "Every month", reason: "Food bits clog it and leave dishes gritty.", source: "Manufacturer guidance", due_on: null, state: "ask" },
  ],
};
