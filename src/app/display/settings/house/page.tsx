import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { CloseX } from "../../close-x";
import { gvasEnv } from "@/lib/gvas";
import { demoName, demoNamed } from "@/lib/demo";
import { demoShut } from "../../demo-ended";
import { DISPLAY_COOKIE } from "@/lib/household";
import { fetchHouse, SAMPLE_HOUSE, type HouseData, type HouseJob } from "@/lib/screen";
import { DraftGuard } from "../draft";

export const metadata: Metadata = { title: "Oma · House", robots: { index: false, follow: false, nocache: true }, referrer: "same-origin" };

const box = "rounded-2xl border border-[#e7e1d4] bg-white p-5";
const h2 = "mb-3 text-[20px] font-semibold";
const button = "min-h-11 rounded-xl bg-[#2f6b3a] px-5 text-[16px] font-semibold text-white";
const select = "min-h-11 rounded-lg border border-[#d8d1c2] bg-white px-3 text-[16px]";
const ghost = "min-h-11 rounded-xl border border-[#d8d1c2] bg-white px-4 text-[16px] font-semibold";
const field = "flex flex-col gap-1 text-[15px] text-[#6b665c]";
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

// What Cam told Oma about the house; Oma uses it for costs, lead warnings and pro lookups.
function YourHouse({ h }: { h: HouseData }) {
  const p = h.profile;
  if (!p) return null;
  return (
    <form id="your-house" method="post" action="/display/settings/save" data-setting className={box}>
      <input type="hidden" name="do" value="house_profile" />
      <h2 className={h2}>Your house</h2>
      {!p.saved && <p className="mb-3 text-[16px] text-[#6b665c]">Not saved yet: fill it in and Save, or text Oma about the house.</p>}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className={field}>{demoName("Zip code (Concord, CA)")}<input name="zip" defaultValue={p.zip} inputMode="numeric" maxLength={10} className={select} /></label>
        <label className={field}>Kind of house<input name="kind" defaultValue={p.kind} maxLength={80} placeholder="1-story ranch" className={select} /></label>
        <label className={field}>Built about<input name="built" type="number" min={1800} max={2100} defaultValue={p.built ?? ""} className={select} /></label>
        <label className={field}>Basement
          <select name="basement" defaultValue={p.basement === null ? "" : p.basement ? "yes" : "no"} className={select}>
            <option value="">Not sure</option><option value="no">No basement</option><option value="yes">Basement</option>
          </select>
        </label>
        <label className={field}>Garage<input name="garage" defaultValue={p.garage} maxLength={80} placeholder="1-car garage" className={select} /></label>
        <label className={field}>DIY
          <select name="diy" defaultValue={p.diy} className={select}>
            <option value="none">Hire it out</option><option value="some">Semi-comfortable</option><option value="handy">Handy</option>
          </select>
        </label>
        <label className={`${field} sm:col-span-2`}>Appliances and systems (commas between)
          <textarea name="appliances" defaultValue={p.appliances.join(", ")} rows={2} maxLength={1200} className="rounded-lg border border-[#d8d1c2] bg-white px-3 py-2 text-[16px] text-[#24211c]" />
        </label>
        <label className={field}>Costs to show
          <select name="costs" defaultValue={p.costs} className={select}>
            <option value="both">Materials only and hired</option><option value="diy">Materials only</option><option value="hired">Hired</option>
          </select>
        </label>
        <label className={field}>Notes<input name="notes" defaultValue={p.notes} maxLength={500} className={select} /></label>
      </div>
      <div className="mt-4"><button className={button}>Save</button></div>
    </form>
  );
}

// Why, how, rough cost and who for one job; a Fixed button for a report item;
// and the read-only pro lookup (names to check, with a request he sends himself).
function JobDetails({ job, h, reports }: { job: HouseJob; h: HouseData; reports: boolean }) {
  const found = job.trade ? h.pros?.[job.trade] : undefined;
  const costs = h.profile?.costs ?? "both";
  const cost = costs === "diy" ? (job.diy_cost && `materials ${job.diy_cost}`) : costs === "hired" ? (job.hired_cost && `hired ${job.hired_cost}`) : job.cost;
  return (
    <div className="flex flex-col gap-2 pb-3">
      {job.how && <p className="text-[15px] text-[#4a463e]"><b>How:</b> {job.how}</p>}
      {(cost || job.who) && (
        <p className="text-[15px] text-[#4a463e]">
          {job.who && <><b>Who:</b> {job.who}. </>}
          {cost && <><b>Rough cost:</b> {cost}.</>}
        </p>
      )}
      {job.lead && <p className="rounded-lg bg-[#fbe9dc] px-3 py-2 text-[15px] text-[#7a3b12]">⚠ {h.lead_note}</p>}
      <div className="flex flex-wrap items-center gap-3">
        {job.report && job.one_time_fix && (
          <form method="post" action="/display/settings/save" data-leave>
            <input type="hidden" name="do" value="house_fixed" />
            {reports && <input type="hidden" name="only" value="reports" />}
            <input type="hidden" name="key" value={job.key} />
            <input type="hidden" name="fixed" value={job.fixed ? "no" : "yes"} />
            <button className={job.fixed ? ghost : button}>{job.fixed ? "Not fixed yet" : "Fixed"}</button>
          </form>
        )}
        {job.trade && h.can_find_pros && (
          <form method="post" action="/display/settings/save" data-leave className="flex items-center gap-3">
            <input type="hidden" name="do" value="house_pros" />
            {reports && <input type="hidden" name="only" value="reports" />}
            <input type="hidden" name="key" value={job.key} />
            {found && <input type="hidden" name="again" value="yes" />}
            <button className={ghost}>{found ? "Look again" : "Find local pros"}</button>
            <span className="text-[14px] text-[#8a8478]">About 20 seconds. Nobody is contacted.</span>
          </form>
        )}
      </div>
      {found && (
        <details className="rounded-xl border border-[#e7e1d4] bg-[#fbf9f4] px-4 py-3 text-[15px]">
          <summary className="min-h-11 cursor-pointer content-center font-semibold">
            {found.pros.length ? `${found.pros.length} ${found.name.toLowerCase()}${found.pros.length === 1 ? "" : "s"} to check` : `No ${found.name.toLowerCase()} found`} near {found.near} (looked {day(found.found_on)})
          </summary>
          <p className="mt-2 text-[#7a3b12]">{h.reliability}</p>
          <ol className="mt-2 flex list-decimal flex-col gap-2 pl-5">
            {found.pros.map((pro) => (
              <li key={pro.name}>
                <b>{pro.name}</b>
                {pro.website && <> · <a href={pro.website} target="_blank" rel="noopener noreferrer nofollow" className="break-all underline">{URL.parse(pro.website)?.host ?? pro.website}</a></>}
                {pro.phone && <> · {pro.phone}</>}
                {pro.license && <> · license #{pro.license} (as listed)</>}
                {pro.why && <span className="block text-[#6b665c]">{pro.why}</span>}
              </li>
            ))}
          </ol>
          <p className="mt-3 font-semibold">Before hiring, check:</p>
          <ul className="list-disc pl-5">
            <li>The license is active and is a {found.license}: <a href={found.check} target="_blank" rel="noopener noreferrer" className="underline">CSLB license check</a>.</li>
            <li>Liability insurance and workers&apos; comp (ask for the certificate).</li>
            <li>A written, itemized quote; get 2 or 3 to compare.</li>
            {job.lead && <li>EPA lead-safe (RRP) certification, since the house is pre-1978.</li>}
          </ul>
          {job.draft && (
            <label className="mt-3 flex flex-col gap-1">
              <span className="font-semibold">A request to copy and send yourself (Oma won&apos;t send it):</span>
              <textarea readOnly defaultValue={job.draft} rows={4} className="rounded-lg border border-[#d8d1c2] bg-white px-3 py-2 text-[15px]" />
            </label>
          )}
        </details>
      )}
    </div>
  );
}

// The House page: Oma's list of house jobs, how often each one is due, and
// whether it's on. Plain forms, each saving on its own.
export default async function HousePage({ searchParams }: PageProps<"/display/settings/house">) {
  if (await demoShut()) redirect("/display");
  const key = gvasEnv.mock ? null : ((await cookies()).get(DISPLAY_COOKIE)?.value ?? null);
  if (!gvasEnv.mock && !key) redirect("/display");
  const loaded = key ? await fetchHouse(key) : { ok: true as const, data: demoNamed(SAMPLE_HOUSE) };
  if (!loaded.ok && loaded.status === 401) redirect("/display");
  const { note, only } = await searchParams;
  const reports = only === "reports";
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
                {demoName("Each week Oma texts Cam one or two jobs (safety and the inspection's watch list first, seasonal ones in season), plus up to 3 questions about when something was last done. Reply done, snooze, skip or not sure. Never to Emily, and nothing goes to Google. If Cam is working that day, it waits for his first day home. It follows the Morning text and nudges switch.")}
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
            <YourHouse h={h} />
            <p className="rounded-xl bg-[#fbf3e1] px-4 py-3 text-[16px]">{h.old_house} {h.rough}</p>
            <div className="flex flex-wrap gap-3" role="group" aria-label="Show">
              <a href="/display/settings/house" data-leave aria-current={reports ? undefined : "page"} className={reports ? ghost + " flex items-center" : button + " flex items-center"}>All jobs</a>
              <a href="/display/settings/house?only=reports" data-leave aria-current={reports ? "page" : undefined} className={reports ? button + " flex items-center" : ghost + " flex items-center"}>From the Jan 2025 reports</a>
            </div>
            {reports && <p className="text-[16px] text-[#6b665c]">Items from the Jan 2025 inspection, roof, sewer and termite reports. Tap Fixed on any one-time fix that&apos;s already done.</p>}
            {Object.entries(h.groups).map(([group, title]) => {
              const jobs = h.jobs.filter((j) => j.group === group && (!reports || j.report));
              if (!jobs.length) return null;
              return (
                <section key={group} className={box}>
                  <h2 className={h2}>{title}</h2>
                  <div className="flex flex-col divide-y divide-[#eee8dc]">
                    {jobs.map((job) => (
                      <div key={job.key} id={job.key}>
                      <form method="post" action="/display/settings/save" data-setting className="flex flex-col gap-2 py-3">
                        <input type="hidden" name="do" value="house_job" />
                        {reports && <input type="hidden" name="only" value="reports" />}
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
                      <JobDetails job={job} h={h} reports={reports} />
                      </div>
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
