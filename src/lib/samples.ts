import { at, shift, type DisplayCard, type DisplayChore, type DisplayData, type DisplayEvent, type DisplayPin, type DisplayRoutine } from "@/lib/household";

// "Load samples" in Settings: made-up items laid over one screen's data so every
// feature shows. They exist only in that screen's responses, never in Google or
// GVAS, so phones, Oma, chore rules and reminders never see them. Every id starts
// with "sample-": the screen badges those and keeps changes to them local.
export const SAMPLES_COOKIE = "oma_samples";
export type SamplesState = "off" | "on" | "cleared";
export const samplesState = (v: string | undefined): SamplesState => (v === "on" || v === "cleared" ? v : "off");
export const SAMPLE_INVITATION = "sample-invitation";

export function withSamples(data: DisplayData, start: string, end: string, today: string): DisplayData {
  const person = (name: string) => data.members.find((m) => !m.is_group && m.name.trim().toLowerCase() === name)?.id;
  const cam = person("cam");
  const murphy = person("murphy");
  const family = data.members.find((m) => m.is_group)?.id;
  const tag = (member: string, trigger: string) =>
    data.tags?.find((t) => t.enabled && (t.member_id === member || t.member_id === null) && t.trigger.trim().toLowerCase() === trigger)?.id ?? null;

  const all: DisplayEvent[] = [];
  const event = (member: string | undefined, e: Omit<DisplayEvent, "id" | "member_id" | "block"> & { block?: DisplayEvent["block"] }) => {
    if (member) all.push({ id: `sample-e${all.length}`, member_id: member, block: null, editable: false, ref: null, ...e });
  };
  if (cam) {
    event(cam, { title: "Working", all_day: true, start: today, end: shift(today, 3), block: "working", ...(data.tags && { tag: tag(cam, "working") }) });
    event(cam, { title: "Vacation", all_day: true, start: shift(today, 7), end: shift(today, 11), block: "vacation", ...(data.tags && { tag: tag(cam, "vacation") }) });
  }
  event(family, { title: "Family dinner", all_day: false, start: at(today, 18), end: at(today, 19.5) });
  event(cam, {
    title: "Dentist", all_day: false, start: at(shift(today, 1), 15), end: at(shift(today, 1), 16),
    location: "100 Example Street, Springfield",
    notes: "A made-up appointment. Tap any event to see its address, a Maps code and notes.",
  });
  event(murphy, { title: "Vet visit", all_day: false, start: at(shift(today, 2), 10), end: at(shift(today, 2), 11) });
  const from = new Date(`${start}T00:00:00-08:00`);
  const until = new Date(`${end}T00:00:00-08:00`);
  const events = all.filter((e) => (e.all_day ? e.start < end && e.end > start : new Date(e.start) < until && new Date(e.end) > from));

  const routines: DisplayRoutine[] = [];
  const routine = (member: string | undefined, text: string) => member && routines.push({ id: `sample-r${routines.length}`, member_id: member, text, note: "", done_at: null });
  routine(cam, "Empty the dishwasher");
  routine(family, "Water the plants");

  const chores: DisplayChore[] = [];
  const chore = (member: string | undefined, text: string, due: number | null = null) =>
    member && chores.push({ id: `sample-c${chores.length}`, member_id: member, text, done_at: null, due_on: due === null ? null : shift(today, due) });
  chore(cam, "Buy birthday candles");
  chore(family, "Pick a movie for Friday");
  chore(family, "Renew the library cards", 3);

  const pins: DisplayPin[] = family
    ? [{
        id: "sample-p0", title: "Welcome to the counter screen", member_id: family, image_url: null, pinned_at: at(today, 9), show_until: null,
        text: "Day, Week and Month are along the top, and this is the Cork board. Tap any card or note to see it bigger.",
      }]
    : [];
  const cards: DisplayCard[] = [{
    id: SAMPLE_INVITATION, member_id: family ?? null, kind: "invite", title: "Holiday party", note: "", has_image: true, width: 900, height: 1200,
    event_day: shift(today, 10), pinned: false, on_shelf: false, created_at: at(today, 9),
  }];

  return {
    ...data,
    events: [...data.events, ...events],
    routines: data.routines && [...data.routines, ...routines],
    chores: data.chores && [...data.chores, ...chores],
    pins: data.pins && [...data.pins, ...pins],
    cards: data.cards && [...cards, ...data.cards],
  };
}

// The sample invitation's picture: a drawing, never a photo.
export function invitationSvg(big: boolean): string {
  const [w, h] = [900, 1200];
  const balloon = (x: number, y: number, c: string) =>
    `<ellipse cx="${x}" cy="${y}" rx="70" ry="88" fill="${c}"/><path d="M${x} ${y + 88} q-18 120 10 230" stroke="#8a7a5c" stroke-width="4" fill="none"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${big ? w : w / 2.5}" height="${big ? h : h / 2.5}" viewBox="0 0 ${w} ${h}"><rect width="100%" height="100%" fill="#fbf3df"/><rect x="40" y="40" width="${w - 80}" height="${h - 80}" fill="none" stroke="#c9a54a" stroke-width="10" stroke-dasharray="30 18"/>${balloon(250, 260, "#d0612a")}${balloon(450, 210, "#3f8f4a")}${balloon(650, 270, "#1d6b8f")}<text x="50%" y="700" font-family="Georgia, serif" font-size="92" text-anchor="middle" fill="#7a4b12">You're invited!</text><text x="50%" y="820" font-family="Georgia, serif" font-size="66" text-anchor="middle" fill="#3b3326">Holiday party</text><text x="50%" y="920" font-family="sans-serif" font-size="44" text-anchor="middle" fill="#5c5446">Saturday at 4 PM</text><text x="50%" y="1080" font-family="sans-serif" font-size="36" text-anchor="middle" fill="#9a8f7a">Sample invitation</text></svg>`;
}
