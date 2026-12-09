import { cookies } from "next/headers";
import { gvasEnv } from "@/lib/gvas";
import { DISPLAY_COOKIE, saveBoardLayout } from "@/lib/household";
import { SAMPLES_COOKIE, samplesState } from "@/lib/samples";
import { addTag, deleteTag, editTag, fetchSettings, findHousePros, saveHouse, saveHouseJob, saveHouseProfile, saveValues, setAskYes, setColor, setMorningTexts, type ScreenValues, type TagInput } from "@/lib/screen";

const NO_STORE = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" };
const one = <T extends string>(v: FormDataEntryValue | null, allowed: readonly T[], fallback: T): T =>
  typeof v === "string" && (allowed as readonly string[]).includes(v) ? (v as T) : fallback;
const hhmm = (v: FormDataEntryValue | null, fallback: string) => (typeof v === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : fallback);
const text = (v: FormDataEntryValue | null) => (typeof v === "string" ? v.slice(0, 60) : "");

// Saves one Settings form (plain POST, so it works without scripts) and goes
// back to Settings. `do` says which form: values, color, tag, new_tag, delete_tag, board_reset.
export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (!origin || !host || URL.parse(origin)?.host !== host) {
    return new Response(null, { status: 403, headers: NO_STORE });
  }
  let page = "/display/settings";
  let hash = "";
  const back = (note: string | null) =>
    new Response(null, { status: 303, headers: { ...NO_STORE, Location: `${page}${note ? `${page.includes("?") ? "&" : "?"}note=${encodeURIComponent(note)}` : ""}${hash}` } });
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return back("That didn't save.");
  }
  const store = await cookies();
  if (["house", "house_job", "house_profile", "house_fixed", "house_pros"].includes(String(form.get("do")))) {
    page = form.get("only") === "reports" ? "/display/settings/house?only=reports" : "/display/settings/house";
  }
  if (form.get("do") === "samples") {
    // Only this screen's cookie changes; GVAS and Google never hold the demo.
    const was = samplesState(store.get(SAMPLES_COOKIE)?.value);
    const want = form.get("samples");
    const next = want === "load" && was !== "on" ? "on" : want === "clear" && was === "on" ? "off" : null;
    if (!next) return back(null);
    store.set(SAMPLES_COOKIE, next, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/display", maxAge: 400 * 24 * 3600 });
    return back(next === "on" ? "Demo calendar on." : "Demo events removed. Your real events are untouched.");
  }
  if (gvasEnv.mock) return back("Saved (sample screen).");
  const key = store.get(DISPLAY_COOKIE)?.value;
  if (!key) return new Response(null, { status: 303, headers: { ...NO_STORE, Location: "/display" } });
  const action = form.get("do");
  if (action === "values") {
    const current = await fetchSettings(key);
    // Each section only sends its own fields, so without the saved ones there is nothing safe to keep.
    if (!current.ok) return back("That didn't save. Try again.");
    const was: ScreenValues = current.data.values;
    // Checkboxes only send when ticked, so read them only from the form that has them.
    const screen = form.has("night");
    const on = (name: string, now: boolean) => (screen ? form.get(name) === "on" : now);
    const values: ScreenValues = {
      ...was,
      night: one(form.get("night"), ["auto", "sunset", "on", "off"], was.night),
      night_from: hhmm(form.get("night_from"), was.night_from ?? "21:00"),
      night_to: hhmm(form.get("night_to"), was.night_to ?? "06:00"),
      dim: on("dim", was.dim),
      text: one(form.get("text"), ["s", "m", "l"], was.text),
      boxes: { chores: on("box_chores", was.boxes.chores), due: on("box_due", was.boxes.due), coming: on("box_coming", was.boxes.coming), oma: on("box_oma", was.boxes.oma) },
      view: one(form.get("view"), ["day", "week", "month", "board"], was.view),
      week_start: one(form.get("week_start"), ["sun", "mon"], was.week_start),
      clock: one(form.get("clock"), ["12", "24"], was.clock),
      saver: (form.get("idle_show") ?? (was.saver ? (was.idle ?? "photos") : "off")) !== "off",
      idle: one(form.get("idle_show"), ["photos", "board", "day", "week", "month"], was.idle ?? "photos") as ScreenValues["idle"],
      saver_minutes: Math.min(60, Math.max(2, Number(form.get("saver_minutes")) || was.saver_minutes)),
      units: one(form.get("units"), ["f", "c"], was.units),
      volume: Math.min(100, Math.max(0, Number(form.get("volume") ?? was.volume) || 0)),
      voice: typeof form.get("voice") === "string" ? text(form.get("voice")).slice(0, 40) : was.voice,
    };
    const result = await saveValues(key, values);
    return back(result.ok ? "Saved." : result.error);
  }
  if (action === "color") {
    const result = await setColor(key, text(form.get("member_id")), text(form.get("color")));
    return back(result.ok ? "Colour saved." : result.error);
  }
  if (action === "ask_yes") {
    const on = form.get("ask_yes") === "on";
    const result = await setAskYes(key, on);
    return back(result.ok ? (on ? "Oma asks Yes first again." : "Oma does small changes right away, with undo.") : result.error);
  }
  if (action === "morning_texts") {
    const on = form.get("morning_texts") === "on";
    const result = await setMorningTexts(key, on);
    return back(result.ok ? (on ? "Morning text and nudges are on." : "Morning text and nudges are off.") : result.error);
  }
  if (action === "house") {
    const day = Number(form.get("day"));
    const on = form.get("house_on");
    const body = { ...(on === "on" || on === "off" ? { on: on === "on" } : {}), ...(Number.isInteger(day) && day >= 0 && day <= 6 && form.has("day") ? { day } : {}) };
    const result = await saveHouse(key, body);
    return back(result.ok ? "Saved." : result.error);
  }
  if (action === "house_job") {
    const job = text(form.get("key"));
    const every = Number(form.get("every_months"));
    const last = text(form.get("last_done"));
    const result = await saveHouseJob(key, job, {
      on: form.get("on") === "on",
      ...(form.has("every_months") && Number.isInteger(every) && every >= 1 ? { every_months: every } : {}),
      // Only a date changed here is sent, so a tick made elsewhere since isn't put back.
      ...(last === text(form.get("was_done")) ? {} : /^\d{4}-\d{2}-\d{2}$/.test(last) ? { last_done: last } : { clear_done: true }),
    });
    hash = `#${encodeURIComponent(job)}`;
    return back(result.ok ? "Saved." : result.error);
  }
  if (action === "house_profile") {
    const long = (v: FormDataEntryValue | null, n: number) => (typeof v === "string" ? v.trim().slice(0, n) : "");
    const built = Number(form.get("built"));
    const basement = form.get("basement");
    const result = await saveHouseProfile(key, {
      zip: long(form.get("zip"), 10), kind: long(form.get("kind"), 80),
      built: Number.isInteger(built) && built >= 1800 && built <= 2100 ? built : null,
      basement: basement === "yes" ? true : basement === "no" ? false : null,
      garage: long(form.get("garage"), 80),
      appliances: long(form.get("appliances"), 1200).split(/[,\n]/).map((a) => a.trim().slice(0, 40)).filter(Boolean).slice(0, 30),
      diy: one(form.get("diy"), ["none", "some", "handy"] as const, "some"),
      costs: one(form.get("costs"), ["both", "diy", "hired"] as const, "both"),
      notes: long(form.get("notes"), 500),
    });
    hash = "#your-house";
    return back(result.ok ? "Saved your house." : result.error);
  }
  if (action === "house_fixed") {
    const job = text(form.get("key"));
    const result = await saveHouseJob(key, job, { fixed: form.get("fixed") === "yes" });
    hash = `#${encodeURIComponent(job)}`;
    return back(result.ok ? (form.get("fixed") === "yes" ? "Marked fixed." : "Marked not fixed yet.") : result.error);
  }
  if (action === "house_pros") {
    // Read-only: Oma searches public listings; nobody is contacted.
    const job = text(form.get("key"));
    const result = await findHousePros(key, job, form.get("again") === "yes");
    hash = `#${encodeURIComponent(job)}`;
    return back(result.ok ? "Here are names to check. Nobody was contacted." : result.error);
  }
  if (action === "board_reset") {
    // Only clears saved spots; cards and stickies themselves are untouched.
    return back((await saveBoardLayout(key, {})) ? "Pinboard put back. Nothing was taken down." : "That didn't save.");
  }
  if (action === "delete_tag") {
    // Only the rule goes; Google events stay, their days just lose this ring.
    const result = await deleteTag(key, text(form.get("id")));
    return back(result.ok ? "Status tag deleted. No calendar events were changed." : result.error);
  }
  if (action === "tag" || action === "new_tag") {
    const member = text(form.get("member_id"));
    const tag: TagInput = {
      name: text(form.get("name")), trigger: text(form.get("trigger")), member_id: member || null,
      color: text(form.get("color")), enabled: action === "new_tag" || form.get("enabled") === "on",
      away: form.get("away") === "on",
    };
    const result = action === "new_tag" ? await addTag(key, tag) : await editTag(key, text(form.get("id")), tag);
    return back(result.ok ? (action === "new_tag" ? "Status tag added." : "Status tag saved.") : result.error);
  }
  return back("That didn't save.");
}
