import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { CloseX } from "../../close-x";
import { gvasEnv } from "@/lib/gvas";
import { DISPLAY_COOKIE } from "@/lib/household";
import { fetchHouse, SAMPLE_HOUSE, type HouseJob } from "@/lib/screen";
import { DraftGuard } from "../draft";

export const metadata: Metadata = { title: "Oma · House", robots: { index: false, follow: false, nocache: true }, referrer: "same-origin" };

const box = "rounded-2xl border border-[#e7e1d4] bg-white p-5";
const h2 = "mb-3 text-[20px] font-semibold";
const button = "min-h-11 rounded-xl bg-[#2f6b3a] px-5 text-[16px] font-semibold text-white";
const select = "min-h-11 rounded-lg border border-[#d8d1c2] bg-white px-3 text-[16px]";
const MONTHS = [1, 2, 3, 4, 6, 9, 12, 18, 24, 36, 48, 60, 84, 120];

const day = (iso: string) =>
  new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-US", { timeZone: "UTC", month: "short", day: "numeric", year: "numeric" });
const months = (n: number) => (n % 12 === 0 ? (n === 12 ? "Every year" : `Every ${n / 12} years`) : n === 1 ? "Every month" : `Every ${n} months`);

function status(job: HouseJob, today: string) {
  if (!job.on) return "Off";
  const by = job.done_by ? ` by ${job.done_by}` : "";
  if (job.one_time_fix) {
    if (job.fixed) return `Done${job.last_done ? ` ${day(job.last_done)}` : ""}${by}.`;
    if (job.fixed === false) return "Not done yet.";
    return "Oma will ask once whether it was done, when and by whom.";
  }
  const last = job.last_done ? `Last done ${day(job.last_done)}${by}.` : "Oma will ask when it was last done.";
  if (job.snoozed_until && job.snoozed_until >= today) return `${last} Snoozed until ${day(job.snoozed_until)}.`;
  if (!job.due_on) return last;
  return `${last} ${job.due_on < today ? "Overdue since" : "Next due"} ${day(job.due_on)}.`;
}

// The House page: Oma's list of house jobs, how often each one is due, and
// whether it's on. Plain forms, each saving on its own.
export default async function HousePage({ searchParams }: PageProps<"/display/settings/house">) {
  const key = gvasEnv.mock ? null : ((await cookies()).get(DISPLAY_COOKIE)?.value ?? null);
  if (!gvasEnv.mock && !key) redirect("/display");
  const loaded = key ? await fetchHouse(key) : { ok: true as const, data: SAMPLE_HOUSE };
  if (!loaded.ok && loaded.status === 401) redirect("/display");
  const { note } = await searchParams;
  const h = loaded.ok ? loaded.data : null;
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Los_Angeles" });
  return (
    <main className="fixed inset-0 z-[60] overflow-y-auto bg-[#f8f5ee] p-5 text-[#24211c]" style={{ fontFamily: "system-ui, sans-serif" }}>
      <div className="mx-auto flex max-w-[980px] flex-col gap-4">
        <div className="flex items-center justify-between">
          <h1 className="text-[28px] font-semibold">House</h1>
          <span className="flex items-center gap-3">
            <a href="/display/settings" data-leave className="flex min-h-11 items-center rounded-xl border border-[#e7e1d4] bg-white px-5 text-[16px] font-semibold">Settings</a>
            <CloseX href="/display" leave label="Close House" className="" />
          </span>
        </div>
        {typeof note === "string" && <p role="status" className="rounded-xl bg-[#e4efe6] px-4 py-3 text-[16px]">{note.slice(0, 120)}</p>}
        {!h && <p className="rounded-xl bg-[#f6dcc8] px-4 py-3 text-[16px]">{loaded.ok ? "" : loaded.error}</p>}
        {h && (
          <>
            <DraftGuard />
            <form method="post" action="/display/settings/save" data-leave className={box}>
              <input type="hidden" name="do" value="house" />
              <h2 className={h2}>Weekly house jobs: {h.on ? "On" : "Off"}</h2>
              <p className="text-[16px] text-[#6b665c]">
                Each week Oma texts Cam one or two jobs (safety and the inspection&apos;s watch list first, seasonal ones in season), plus up to 3 questions about when something was last done. Reply done, snooze, skip or not sure. Never to Emily, and nothing goes to Google. If Cam is working that day, it waits for his first day home. It follows the Morning text and nudges switch.
              </p>
              <p className="mt-2 text-[16px] font-semibold">{h.caveat}</p>
              <div className="mt-4 flex flex-wrap items-center gap-3 text-[16px]">
                Text on
                <select name="day" defaultValue={h.day} className={select}>
                  {h.days.map((d, i) => <option key={d} value={i}>{d}s</option>)}
                </select>
                <label className="flex min-h-11 items-center gap-2 rounded-lg border border-[#d8d1c2] px-3">
                  <input type="radio" name="house_on" value="on" defaultChecked={h.on} className="h-5 w-5" /> On
                </label>
                <label className="flex min-h-11 items-center gap-2 rounded-lg border border-[#d8d1c2] px-3">
                  <input type="radio" name="house_on" value="off" defaultChecked={!h.on} className="h-5 w-5" /> Off
                </label>
                <button className={button}>Save</button>
              </div>
            </form>
            <p className="rounded-xl bg-[#fbf3e1] px-4 py-3 text-[16px]">{h.old_house}</p>
            {Object.entries(h.groups).map(([group, title]) => {
              const jobs = h.jobs.filter((j) => j.group === group);
              if (!jobs.length) return null;
              return (
                <section key={group} className={box}>
                  <h2 className={h2}>{title}</h2>
                  <div className="flex flex-col divide-y divide-[#eee8dc]">
                    {jobs.map((job) => (
                      <form key={job.key} id={job.key} method="post" action="/display/settings/save" data-setting className="flex flex-col gap-2 py-3">
                        <input type="hidden" name="do" value="house_job" />
                        <input type="hidden" name="key" value={job.key} />
                        <input type="hidden" name="was_done" value={job.last_done ?? ""} />
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <span className={`text-[17px] font-semibold ${job.on ? "" : "text-[#8a8478]"}`}>{job.name}</span>
                          <span className="text-[14px] text-[#6b665c]">{job.one_time_fix ? "Once" : job.typical}</span>
                        </div>
                        <p className="text-[15px] text-[#4a463e]">{job.reason} <span className="text-[#8a8478]">({job.source})</span></p>
                        {job.hint && <p className="text-[15px] italic text-[#6b665c]">Hint: {job.hint}</p>}
                        <p className="text-[15px] text-[#6b665c]">{status(job, today)}</p>
                        <div className="flex flex-wrap items-center gap-3 text-[16px]">
                          <label className="flex min-h-11 items-center gap-2 rounded-lg border border-[#d8d1c2] px-3">
                            <input type="checkbox" name="on" defaultChecked={job.on} className="h-5 w-5" /> On
                          </label>
                          {!job.one_time_fix && (
                            <select name="every_months" defaultValue={job.every_months} aria-label={`How often: ${job.name}`} className={select}>
                              {[...new Set([...MONTHS, job.every_months])].sort((a, b) => a - b).map((n) => (
                                <option key={n} value={n}>{months(n)}{n === job.usual_months ? " (usual)" : ""}</option>
                              ))}
                            </select>
                          )}
                          <label className="flex min-h-11 items-center gap-2">
                            {job.one_time_fix ? "Done on" : "Last done"}
                            <input type="date" name="last_done" defaultValue={job.last_done ?? ""} max={today} className={select} />
                          </label>
                          <button className={button}>Save</button>
                        </div>
                      </form>
                    ))}
                  </div>
                </section>
              );
            })}
          </>
        )}
      </div>
    </main>
  );
}
