import type { Metadata } from "next";
import { CloseX } from "../close-x";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { gvasEnv } from "@/lib/gvas";
import { DISPLAY_COOKIE, sampleDisplay } from "@/lib/household";
import { fetchSettings, SCREEN_DEFAULTS, type ScreenSettings } from "@/lib/screen";
import { local, shift } from "../shared";
import { tagsOf } from "../status";
import { DraftGuard } from "./draft";
import { demoName, demoNamed } from "@/lib/demo";
import { demoShut } from "../demo-ended";
import { HearIt } from "../voice";
import { FlightSoundSettings } from "../flight-sound";
import { HolidaySettings, YearlySettings } from "../holidays";
import { DinnerSettings } from "./dinner";
import { PinboardSpeed } from "../pinboard-speed";
import { SAMPLES_COOKIE, samplesState } from "@/lib/samples";

const built = () =>
  new Date(process.env.DISPLAY_BUILT_AT ?? 0).toLocaleString("en-US", { timeZone: "America/Los_Angeles", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

export const metadata: Metadata = { title: "Oma · Settings", robots: { index: false, follow: false, nocache: true }, referrer: "same-origin" };

const SAMPLE_PALETTE: Record<string, string> = {
  "#d0612a": "orange", "#b8456b": "rose", "#6a4bc4": "purple", "#1d6b8f": "blue", "#4b5563": "slate",
  "#2f7d4f": "green", "#a16207": "amber", "#0f766e": "teal", "#7a2445": "berry", "#7a4d10": "brown",
};

function sample(): ScreenSettings {
  const today = local(new Date(), "America/Los_Angeles").day;
  const data = sampleDisplay(shift(today, -7), shift(today, 7), today);
  return { values: SCREEN_DEFAULTS, tags: tagsOf(data), members: data.members, palette: SAMPLE_PALETTE, changes: [] };
}

const box = "rounded-2xl border border-[#e7e1d4] bg-white p-5";
const h2 = "mb-3 text-[20px] font-semibold";
const field = "flex min-h-11 items-center gap-3 text-[16px]";
const button = "min-h-11 rounded-xl bg-[#2f6b3a] px-5 text-[16px] font-semibold text-white";
const select = "min-h-11 rounded-lg border border-[#d8d1c2] bg-white px-3 text-[16px]";

// How big each text size makes the screen (matches TEXT_ZOOM on the counter).
const TEXT_PREVIEW: Record<string, number> = { s: 0.9, m: 1, l: 1.2 };

function Choice({ name, value, options, sizes }: { name: string; value: string; options: [string, string][]; sizes?: Record<string, number> }) {
  return (
    <span className="flex flex-wrap gap-2">
      {options.map(([v, label]) => (
        <label key={v} className="flex min-h-11 items-center gap-2 rounded-lg border border-[#d8d1c2] px-3">
          <input type="radio" name={name} value={v} defaultChecked={value === v} className="h-5 w-5" />
          {sizes ? <span style={{ fontSize: `${16 * sizes[v]}px` }}>{label}</span> : label}
        </label>
      ))}
    </span>
  );
}

function Colors({ palette, value }: { palette: Record<string, string>; value: string }) {
  return (
    <span className="flex flex-wrap gap-1.5">
      {Object.entries(palette).map(([hex, name]) => (
        <label key={hex} className="flex h-11 w-11 items-center justify-center" title={name}>
          <input type="radio" name="color" value={hex} defaultChecked={hex === value} aria-label={name} className="peer sr-only" />
          <span className="h-8 w-8 rounded-full ring-offset-2 peer-checked:ring-[3px] peer-checked:ring-[#24211c] peer-focus-visible:outline" style={{ background: hex }} />
        </label>
      ))}
    </span>
  );
}

// One screen of plain forms (each saves on its own, so it works without
// scripts). Settings change only how this screen looks and sounds.
export default async function SettingsPage({ searchParams }: PageProps<"/display/settings">) {
  if (await demoShut()) redirect("/display");
  const key = gvasEnv.mock ? null : ((await cookies()).get(DISPLAY_COOKIE)?.value ?? null);
  const samples = samplesState((await cookies()).get(SAMPLES_COOKIE)?.value);
  if (!gvasEnv.mock && !key) redirect("/display");
  const loaded = key ? await fetchSettings(key) : { ok: true as const, data: demoNamed(sample()) };
  if (!loaded.ok && loaded.status === 401) redirect("/display");
  const { note } = await searchParams;
  const s = loaded.ok ? loaded.data : null;
  const v = s?.values ?? SCREEN_DEFAULTS;
  const people = s?.members ?? [];
  const whose = (id: string | null) => (id ? (s?.members.find((m) => m.id === id)?.name ?? "") : "Everyone");
  return (
    <main className="fixed inset-0 z-[60] overflow-y-auto bg-[#f8f5ee] p-5 text-[#24211c]" style={{ fontFamily: "system-ui, sans-serif" }}>
      <div className="mx-auto flex max-w-[980px] flex-col gap-4">
        <div className="flex items-center justify-between">
          <h1 className="text-[28px] font-semibold">Settings</h1>
          <span className="flex items-center gap-3">
            <a href="/display" data-leave className="flex min-h-11 items-center rounded-xl border border-[#e7e1d4] bg-white px-5 text-[16px] font-semibold">Done</a>
            <CloseX href="/display" leave label="Close Settings" className="" />
          </span>
        </div>
        <p className="flex flex-wrap items-center gap-3 text-[14px] text-[#6b665c]">
          Screen software from {built()} (version {process.env.DISPLAY_BUILD}). The calendar itself updates every 30 seconds.
          {/* A full page load, so the screen picks up the newest version; pairing is kept. */}
          <a href="/display" data-leave className="flex min-h-11 items-center rounded-xl border border-[#e7e1d4] bg-white px-4 text-[15px] font-semibold text-[#24211c]">Refresh now</a>
        </p>
        {typeof note === "string" && <p role="status" className="rounded-xl bg-[#e4efe6] px-4 py-3 text-[16px]">{note.slice(0, 120)}</p>}
        {!s && <p className="rounded-xl bg-[#f6dcc8] px-4 py-3 text-[16px]">{loaded.ok ? "" : loaded.error}</p>}
        {s && (
          <>
            <DraftGuard />
            <form method="post" action="/display/settings/save" data-setting className={box}>
              <input type="hidden" name="do" value="values" />
              <h2 className={h2}>This screen</h2>
              <div className="grid gap-3 min-[900px]:grid-cols-2">
                <div className={field}>Night mode <Choice name="night" value={v.night} options={[["auto", "Set hours"], ["sunset", "Sunset"], ["on", "On"], ["off", "Off"]]} /></div>
                <div className={field}>
                  Set hours: from
                  <input type="time" name="night_from" aria-label="Night starts at" defaultValue={v.night_from ?? "21:00"} className={select} />
                  to
                  <input type="time" name="night_to" aria-label="Night ends at" defaultValue={v.night_to ?? "06:00"} className={select} />
                </div>
                <label className={field}><input type="checkbox" name="dim" defaultChecked={v.dim} className="h-5 w-5" /> Dimmer and warmer at night</label>
                <div className={field}>Text size <Choice name="text" value={v.text} options={[["s", "Small"], ["m", "Medium"], ["l", "Large"]]} sizes={TEXT_PREVIEW} /></div>
                <div className={field}>
                  Start on
                  <select name="view" defaultValue={v.view} className={select}>
                    <option value="day">Day by person</option><option value="week">Week</option><option value="month">Month</option><option value="board">Pinboard</option>
                  </select>
                </div>
                <div className={field}>Week starts <Choice name="week_start" value={v.week_start} options={[["sun", "Sunday"], ["mon", "Monday"]]} /></div>
                <div className={field}>Clock <Choice name="clock" value={v.clock} options={[["12", "12 hour"], ["24", "24 hour"]]} /></div>
                <div className={field}>Weather <Choice name="units" value={v.units} options={[["f", "°F"], ["c", "°C"]]} /></div>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2 text-[16px]">
                Show:
                {([["box_chores", "Today's chores", v.boxes.chores], ["box_due", "Due soon", v.boxes.due], ["box_coming", "Coming up", v.boxes.coming], ["box_oma", "Oma box", v.boxes.oma]] as const).map(([name, label, on]) => (
                  <label key={name} className="flex min-h-11 items-center gap-2 rounded-lg border border-[#d8d1c2] px-3"><input type="checkbox" name={name} defaultChecked={on} className="h-5 w-5" /> {label}</label>
                ))}
              </div>
              <div className="mt-3">Oma voice <Choice name="voice" value={v.voice === "off" ? "off" : "on"} options={[["on", "On"], ["off", "Off"]]} /></div>
              <input type="hidden" name="volume" value={v.volume} />
              <button className={`${button} mt-4`}>Save</button>
            </form>

            <section className={box}>
              <h2 className={h2}>Person colours</h2>
              <div className="flex flex-col gap-2">
                {people.map((m) => (
                  <form key={m.id} method="post" action="/display/settings/save" data-setting className="flex flex-wrap items-center gap-3">
                    <input type="hidden" name="do" value="color" />
                    <input type="hidden" name="member_id" value={m.id} />
                    <span className="w-20 text-[17px] font-semibold">{m.name}</span>
                    <Colors palette={s.palette} value={m.color ?? ""} />
                    <button className={button}>Save</button>
                  </form>
                ))}
              </div>
            </section>

            <section className={box}>
              <h2 className={h2}>Status tags</h2>
              <p className="mb-3 text-[15px] text-[#6b665c]">An all-day event whose title starts with the event title rings that person&apos;s day and fills it with the colour. Family-calendar tags go on everyone&apos;s day. For example &quot;Vacation: Tahoe&quot; or &quot;Working&quot;.</p>
              <div className="flex flex-col gap-3">
                {[...s.tags.map((t) => ({ t, add: false })), { t: { id: "", name: "", trigger: "", member_id: null, color: "#2f7d4f", enabled: true, away: false }, add: true }].map(({ t, add }) => (
                  <div key={t.id || "new"} className="flex flex-col gap-1">
                  <form method="post" action="/display/settings/save" data-setting className="flex flex-wrap items-center gap-2 rounded-xl border border-[#ece6d8] p-3" style={{ background: add ? "#faf8f2" : `${t.color}14` }}>
                    <input type="hidden" name="do" value={add ? "new_tag" : "tag"} />
                    {!add && <input type="hidden" name="id" value={t.id} />}
                    <span className="h-6 w-6 rounded-md" style={{ border: `3px solid ${t.color}`, background: `${t.color}2e` }} aria-hidden />
                    <input name="name" defaultValue={t.name} placeholder={add ? "New tag (Trip)" : "Name"} aria-label="Name" maxLength={40} required className={`${select} w-36`} />
                    <input name="trigger" defaultValue={t.trigger} placeholder="Event title" aria-label="Event title that turns it on" maxLength={40} required className={`${select} w-32`} />
                    <select name="member_id" defaultValue={t.member_id ?? ""} aria-label="Whose calendar" className={select}>
                      <option value="">Everyone</option>
                      {s.members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
                    </select>
                    <Colors palette={s.palette} value={t.color} />
                    {!add && <label className="flex min-h-11 items-center gap-2"><input type="checkbox" name="enabled" defaultChecked={t.enabled} className="h-5 w-5" /> On</label>}
                    <label className="flex min-h-11 items-center gap-2"><input type="checkbox" name="away" defaultChecked={t.away} className="h-5 w-5" /> Not home for chores</label>
                    <button className={button}>{add ? "Add" : "Save"}</button>
                    {!add && <span className="sr-only">{whose(t.member_id)}</span>}
                  </form>
                  {!add && (
                    <details className="ml-3 text-[15px]">
                      <summary className="inline-flex min-h-11 cursor-pointer items-center text-[#8a3b12]">Delete this tag…</summary>
                      <form method="post" action="/display/settings/save" data-leave className="flex flex-wrap items-center gap-3 pb-2">
                        <input type="hidden" name="do" value="delete_tag" />
                        <input type="hidden" name="id" value={t.id} />
                        <span>Delete &quot;{t.name}&quot;? Days with a &quot;{t.trigger}&quot; event just lose this ring; no calendar events change.</span>
                        <button className="rounded-full px-5 py-2.5 text-[16px] font-semibold text-white" style={{ background: "#a3361f" }}>Yes, delete it</button>
                      </form>
                    </details>
                  )}
                </div>
                ))}
              </div>
            </section>

            <form method="post" action="/display/settings/save" data-leave className={box}>
              <input type="hidden" name="do" value="ask_yes" />
              <input type="hidden" name="ask_yes" value={s.ask_yes ? "off" : "on"} />
              <h2 className={h2}>Ask Yes before small changes: {s.ask_yes ? "On" : "Off"}</h2>
              <p className="text-[16px] text-[#6b665c]">
                {s.ask_yes
                  ? "Oma asks for a Yes before every change she makes by text."
                  : "Oma just adds shopping items, chores, to-dos, reminders, birthdays and new events, and pins cards, then says what she did. Text undo within 10 minutes to take it back."}{" "}
                She always asks Yes before changing or deleting calendar events or statuses, texting anyone else, anything about {demoName("Emily")}, and settings.
              </p>
              <button className={`${button} mt-4`}>{s.ask_yes ? "Turn off: just do small changes" : "Turn on: ask Yes first"}</button>
            </form>

            <form method="post" action="/display/settings/save" data-leave className={box}>
              <input type="hidden" name="do" value="morning_texts" />
              <input type="hidden" name="morning_texts" value={s.morning_texts === false ? "on" : "off"} />
              <h2 className={h2}>Morning text and nudges: {s.morning_texts === false ? "Off" : "On"}</h2>
              <p className="text-[16px] text-[#6b665c]">
                {s.morning_texts === false
                  ? "Oma doesn't text the morning summary or her nudges. The morning card still shows here, and reminders you set yourself still go out."
                  : demoName("Oma texts Cam the morning summary at 7 AM, a nudge an hour before appointments, and one at 5 PM for to-dos still open. At most 6 a day, none 9 PM to 7 AM.")}
              </p>
              <button className={`${button} mt-4`}>{s.morning_texts === false ? "Turn on" : "Turn off"}</button>
            </form>

            <section className={box}>
              <h2 className={h2}>House</h2>
              <p className="text-[16px] text-[#6b665c]">Oma&apos;s list of house jobs and the January 2025 inspection&apos;s watch list: how often each is due, when it was last done, which day the weekly text goes out, and turning any of them off.</p>
              <a href="/display/settings/house" data-leave className={`${button} mt-4 inline-flex items-center`}>Open House</a>
            </section>

            <form method="post" action="/display/settings/save" data-leave className={box}>
              <input type="hidden" name="do" value="board_reset" />
              <h2 className={h2}>Pinboard</h2>
              <p className="text-[16px] text-[#6b665c]">Moves every card and sticky back to its automatic spot and size, on every screen. Nothing is taken down.</p>
              <button className={`${button} mt-4`}>Put everything back</button>
              <PinboardSpeed />
            </form>

            <form method="post" action="/display/settings/save" data-leave className={box}>
              <input type="hidden" name="do" value="samples" />
              <input type="hidden" name="samples" value={samples === "on" ? "clear" : "load"} />
              <h2 className={h2}>Demo calendar: {samples === "on" ? "On" : "Off"}</h2>
              {samples === "on" ? (
                <>
                  <p className="text-[16px] text-[#6b665c]">A made-up busy household is showing on Day, Week, Month and Coming up, next to your real events. It&apos;s on this screen only: nothing goes to Google, phones, reminders or the Pinboard. Removing it takes off only the demo events; everything real stays.</p>
                  <button className={`${button} mt-4`}>Remove demo events</button>
                </>
              ) : (
                <>
                  <p className="text-[16px] text-[#6b665c]">Shows a made-up busy household (flights, work, walks, dinners and to-dos) next to your real events, to see what the calendar can look like. On this screen only: nothing goes to Google, phones, reminders or the Pinboard.</p>
                  <button className={`${button} mt-4`}>Turn on the demo calendar</button>
                </>
              )}
            </form>

            <section className={box}>
              <h2 className={h2}>Oma voice</h2>
              <p className="text-[16px] text-[#6b665c]">Tap the mic at the bottom left and talk. It stops by itself after a moment of quiet (or tap it again), and never listens longer than 20 seconds. The mic is on only while it says Listening, and the recording is thrown away once it&apos;s turned into text. Oma&apos;s voice is Marin. Turn voice on or off above, next to Show.</p>
              <HearIt />
            </section>

            <FlightSoundSettings box={box} h2={h2} />

            <HolidaySettings box={box} h2={h2} />

            <YearlySettings box={box} h2={h2} />

            <DinnerSettings box={box} h2={h2} members={s.members.filter((m) => !m.is_group)} />

            <form method="post" action="/display/settings/save" data-setting className={box}>
              <input type="hidden" name="do" value="values" />
              <h2 className={h2}>When idle</h2>
              <div className={field}>
                <select name="idle_show" defaultValue={v.saver ? (v.idle ?? "photos") : "off"} className={select}>
                  <option value="off">Stay on this screen</option><option value="day">Go back to Day by person</option><option value="week">Go back to Week</option><option value="month">Go back to Month</option><option value="photos">Board photo screen saver</option><option value="board">Pinboard, full screen</option>
                </select>
                after
                <select name="saver_minutes" defaultValue={String(v.saver_minutes)} className={select}>
                  {[2, 5, 10, 15, 30, 60].map((m) => <option key={m} value={m}>{m} min</option>)}
                </select>
              </div>
              <p className="mt-2 text-[14px] text-[#6b665c]">A tap after the screen saver comes back to the screen you were on.</p>
              <button className={`${button} mt-4`}>Save</button>
            </form>

            {s.changes.length > 0 && (
              <section className={box}>
                <h2 className={h2}>Recent changes</h2>
                <ul className="flex flex-col gap-1 text-[14px] text-[#6b665c]">
                  {s.changes.slice(0, 8).map((c) => <li key={`${c.at}${c.what}`}>{new Date(c.at).toLocaleString("en-US", { timeZone: "America/Los_Angeles", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })} · {c.by}: {c.what}</li>)}
                </ul>
              </section>
            )}
          </>
        )}
      </div>
    </main>
  );
}
