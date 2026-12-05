import { fetchDisplay, sampleDisplay, type DisplayData } from "@/lib/household";
import { FALLBACK_TZ, local, range, sideRange, type InitialDisplay, type View } from "./shared";

type Loaded = { today: string; data: DisplayData | null; upcoming: DisplayData | null };

// Today's view for the first HTML, so a browser that can't run the client
// JS still shows it. A null key means sample data. A null view is this
// screen's start view from its Settings.
export async function loadInitial(key: string | null, asked: View | null, who: string | null): Promise<InitialDisplay | "unauthorized"> {
  const now = new Date();
  let view: View = asked ?? "day";
  let mon = false;
  const load = async (tz: string): Promise<Loaded | "unauthorized"> => {
    const today = local(now, tz).day;
    const [start, end] = range(view, today, mon);
    const [from, until] = sideRange(today);
    if (!key) return { today, data: sampleDisplay(start, end, today), upcoming: sampleDisplay(from, until, today) };
    const [main, next] = await Promise.all([fetchDisplay(key, start, end), fetchDisplay(key, from, until)]);
    if (!main.ok && main.status === "unauthorized") return "unauthorized";
    return { today, data: main.ok ? main.data : null, upcoming: next.ok ? next.data : null };
  };
  let got = await load(FALLBACK_TZ);
  if (got === "unauthorized") return got;
  const tz = got.data?.time_zone ?? FALLBACK_TZ;
  // The household's "today" can differ from the fallback zone's.
  const screen = got.data?.screen;
  const want = asked ?? screen?.view ?? "day";
  const monday = screen?.week_start === "mon";
  if (local(now, tz).day !== got.today || want !== view || (monday && (want === "week" || want === "month"))) {
    view = want;
    mon = monday;
    got = await load(tz);
    if (got === "unauthorized") return got;
  }
  const person = got.data?.members.some((m) => m.id === who && !m.is_group) ? who : null;
  return { now: now.toISOString(), tz, view, who: person, data: got.data, upcoming: got.upcoming };
}
