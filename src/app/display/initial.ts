import { fetchDisplay, sampleDisplay, type DisplayData } from "@/lib/household";
import { FALLBACK_TZ, local, range, sideRange, type InitialDisplay, type View } from "./shared";

type Loaded = { today: string; data: DisplayData | null; upcoming: DisplayData | null };

// Today's view for the first HTML, so a browser that can't run the client
// JS still shows it. A null key means sample data.
export async function loadInitial(key: string | null, view: View, who: string | null): Promise<InitialDisplay | "unauthorized"> {
  const now = new Date();
  const load = async (tz: string): Promise<Loaded | "unauthorized"> => {
    const today = local(now, tz).day;
    const [start, end] = range(view, today);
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
  if (local(now, tz).day !== got.today) {
    got = await load(tz);
    if (got === "unauthorized") return got;
  }
  const person = got.data?.members.some((m) => m.id === who && !m.is_group) ? who : null;
  return { now: now.toISOString(), tz, view, who: person, data: got.data, upcoming: got.upcoming };
}
