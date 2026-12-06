import { at, shift, type DisplayChore, type DisplayData, type DisplayEvent, type DisplayRoutine } from "@/lib/household";

export const SAMPLES_COOKIE = "oma_samples";
// "cleared" is from before the demo could be turned on again; it counts as off.
export type SamplesState = "off" | "on";
export const samplesState = (v: string | undefined): SamplesState => (v === "on" ? "on" : "off");
export const SAMPLE_INVITATION = "sample-invitation";

// A small steady hash, so the same day always gets the same demo events.
function roll(day: string, salt: string): number {
  let h = 2166136261;
  for (const ch of day + salt) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return ((h >>> 0) % 1000) / 1000;
}

const FLIGHTS = [["KTEB", "KPBI"], ["KPBI", "KHPN"], ["KSJC", "KLAS"], ["KLAS", "KSNA"], ["KDAL", "KASE"], ["KASE", "KVNY"], ["KBED", "KMVY"], ["KMDW", "KTEB"]];
const FRIENDS = ["Jess", "Priya", "Sam", "Mara", "Lena"];

// "Demo calendar" in Settings: a busy, made-up household laid over one screen's
// data. It exists only in that screen's responses, never in Google or GVAS, so
// phones, Oma, chore rules and reminders never see it, and nothing goes on the
// Pinboard. Every id starts with "sample-": the screen keeps changes to them local.
export function withSamples(data: DisplayData, start: string, end: string, today: string): DisplayData {
  const person = (name: string) => data.members.find((m) => !m.is_group && m.name.trim().toLowerCase() === name)?.id;
  const cam = person("cam");
  const emily = person("emily");
  const murphy = person("murphy");
  const family = data.members.find((m) => m.is_group)?.id;
  const tag = (member: string, trigger: string) =>
    data.tags?.find((t) => t.enabled && (t.member_id === member || t.member_id === null) && t.trigger.trim().toLowerCase() === trigger)?.id ?? null;

  const all: DisplayEvent[] = [];
  const event = (member: string | undefined, e: Omit<DisplayEvent, "id" | "member_id" | "block"> & { block?: DisplayEvent["block"] }) => {
    if (member) all.push({ id: `sample-e${all.length}`, member_id: member, block: null, editable: false, ref: null, ...e });
  };
  const timed = (member: string | undefined, day: string, from: number, to: number, title: string, extra: Partial<DisplayEvent> = {}) =>
    event(member, { title, all_day: false, start: at(day, from), end: at(day, to), ...extra });

  // Cam works seven days on, seven off (on in even weeks counted from a fixed Monday).
  // Week number, never negative, so dates before the starting Monday repeat too.
  const weekOf = (day: string) => {
    const n = Math.floor((Date.parse(`${day}T12:00:00Z`) - Date.parse("2026-01-05T12:00:00Z")) / (7 * 86_400_000));
    return ((n % 12) + 12) % 12;
  };
  const working = (day: string) => weekOf(day) % 2 === 0;
  for (let day = shift(start, -7); day < shift(end, 7); day = shift(day, 1)) {
    const dow = new Date(`${day}T12:00:00Z`).getUTCDay();
    const r = (salt: string) => roll(day, salt);
    if (cam) {
      if (working(day) && dow === 1)
        event(cam, { title: "Working", all_day: true, start: day, end: shift(day, 7), block: "working", ...(data.tags && { tag: tag(cam, "working") }) });
      if (working(day)) {
        const legs = 1 + Math.floor(r("legs") * 2);
        let hour = 7 + Math.floor(r("dep") * 3);
        for (let leg = 0; leg < legs; leg++) {
          const [from, to] = FLIGHTS[Math.floor(r(`f${leg}`) * FLIGHTS.length)];
          const length = 1.5 + Math.round(r(`l${leg}`) * 4) / 2;
          timed(cam, day, hour, hour + length, `Flight ${from} → ${to}`);
          hour += length + 1.5;
        }
      } else {
        if (dow === 1 || dow === 3 || dow === 5) timed(cam, day, 6.5, 7.5, "Gym");
        if (dow === 2) timed(cam, day, 11, 12, r("e") < 0.5 ? "Costco run" : "Car wash and gas");
        if (dow === 4 && r("hc") < 0.4) timed(cam, day, 13, 13.75, "Haircut");
        if (dow === 6) timed(cam, day, 8, 9.5, "Bike ride with Dan");
      }
    }
    if (emily) {
      if (dow >= 1 && dow <= 4) timed(emily, day, 9, 15, "Work");
      if (dow === 1 || dow === 3) timed(emily, day, 7, 8, "Pilates");
      if (dow === 4) timed(emily, day, 18.5, 20, "Spanish class");
      if (dow === 2 && weekOf(day) % 2 === 1) timed(emily, day, 19, 21, "Book club");
      if (dow === 6) timed(emily, day, 10, 11, `Coffee with ${FRIENDS[Math.floor(r("fr") * FRIENDS.length)]}`);
      if (dow === 5 && r("yo") < 0.6) timed(emily, day, 12, 13, "Lunch with Mom");
    }
    if (murphy) {
      if (dow === 0 || dow === 6) timed(murphy, day, 8, 9, "Beach walk");
      if (dow !== 0) timed(murphy, day, 17.5, 18, "Evening walk");
      if (dow === 3 && weekOf(day) % 4 === 1) timed(murphy, day, 10, 11, "Vet checkup", { location: "Bayside Animal Hospital" });
      if (dow === 6 && weekOf(day) % 4 === 2) timed(murphy, day, 9, 10.5, "Grooming at Fluffy Paws");
      if (dow === 2) timed(murphy, day, 13, 14, "Dog park with Biscuit");
    }
    if (family) {
      if (dow === 0) timed(family, day, 17.5, 19, "Sunday dinner at Mom's");
      if (dow === 5) timed(family, day, 18, 19.5, "Pizza night");
      if (dow === 0) timed(family, day, 9, 10, "Farmers market");
      if (dow === 6 && weekOf(day) % 3 === 0) timed(family, day, 14, 16, "Mia's birthday party", { location: "Rollerworld" });
      if (dow === 3) timed(family, day, 19, 20, "Movie night");
      if (dow === 4 && weekOf(day) % 2 === 0) event(family, { title: "Trash and recycling", all_day: true, start: day, end: shift(day, 1) });
      if (dow === 5 && weekOf(day) % 4 === 3)
        event(family, { title: "Tahoe weekend", all_day: true, start: day, end: shift(day, 3), location: "South Lake Tahoe" });
      if (dow === 6 && weekOf(day) % 3 === 1) timed(family, day, 18.5, 21, "Dinner with the Hendersons");
    }
  }
  const from = new Date(`${start}T00:00:00-08:00`);
  const until = new Date(`${end}T00:00:00-08:00`);
  const events = all.filter((e) => (e.all_day ? e.start < end && e.end > start : new Date(e.start) < until && new Date(e.end) > from));

  const routines: DisplayRoutine[] = [];
  const routine = (member: string | undefined, text: string) => member && routines.push({ id: `sample-r${routines.length}`, member_id: member, text, note: "", done_at: null });
  routine(cam, "Empty the dishwasher");
  routine(emily, "Water the plants");
  routine(family, "Feed Murphy");

  // To-dos with a due date: they show under Due soon, never on the Pinboard.
  const chores: DisplayChore[] = [];
  const chore = (member: string | undefined, text: string, due: number) =>
    member && chores.push({ id: `sample-c${chores.length}`, member_id: member, text, done_at: null, due_on: shift(today, due) });
  chore(emily, "RSVP to Mia's party", 1);
  chore(cam, "Book Murphy's grooming", 2);
  chore(family, "Order holiday cards", 4);
  chore(cam, "Pick up dry cleaning", 5);

  return {
    ...data,
    events: [...data.events, ...events],
    routines: data.routines && [...data.routines, ...routines],
    chores: data.chores && [...data.chores, ...chores],
  };
}

// The sample invitation's picture: a drawing, never a photo.
export function invitationSvg(big: boolean): string {
  const [w, h] = [900, 1200];
  const balloon = (x: number, y: number, c: string) =>
    `<ellipse cx="${x}" cy="${y}" rx="70" ry="88" fill="${c}"/><path d="M${x} ${y + 88} q-18 120 10 230" stroke="#8a7a5c" stroke-width="4" fill="none"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${big ? w : w / 2.5}" height="${big ? h : h / 2.5}" viewBox="0 0 ${w} ${h}"><rect width="100%" height="100%" fill="#fbf3df"/><rect x="40" y="40" width="${w - 80}" height="${h - 80}" fill="none" stroke="#c9a54a" stroke-width="10" stroke-dasharray="30 18"/>${balloon(250, 260, "#d0612a")}${balloon(450, 210, "#3f8f4a")}${balloon(650, 270, "#1d6b8f")}<text x="50%" y="700" font-family="Georgia, serif" font-size="92" text-anchor="middle" fill="#7a4b12">You're invited!</text><text x="50%" y="820" font-family="Georgia, serif" font-size="66" text-anchor="middle" fill="#3b3326">Holiday party</text><text x="50%" y="920" font-family="sans-serif" font-size="44" text-anchor="middle" fill="#5c5446">Saturday at 4 PM</text><text x="50%" y="1080" font-family="sans-serif" font-size="36" text-anchor="middle" fill="#9a8f7a">Sample invitation</text></svg>`;
}
