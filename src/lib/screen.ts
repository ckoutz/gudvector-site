// Counter screen Settings client (server-side only, like household.ts): how
// one paired screen looks and sounds, its status tags and person colours.
// Nothing here reaches accounts, keys, texts, calendars or pairing.

import { gvasEnv } from "@/lib/gvas";
import type { DisplayMember } from "@/lib/household";

export type ScreenValues = {
  night: "auto" | "on" | "off";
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
  night: "auto", dim: true, text: "m", boxes: { chores: true, due: true, coming: true, oma: true },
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
    if (res.status === 422) {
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
