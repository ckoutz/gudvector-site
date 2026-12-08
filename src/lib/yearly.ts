// Birthdays and anniversaries Oma added by text, shown in their own look
// every year (never as a person's event).

// sticker: the one its label shows; none is the cake (birthday), heart (anniversary) or star.
export type Yearly = { id: string; title: string; month: number; day: number; since?: number | null; sticker?: string | null };
export type YearlyKind = "birthday" | "anniversary" | "date";
export type YearlyMark = { id: string; day: string; label: string; kind: YearlyKind; sticker: string };

const pad = (n: number) => String(n).padStart(2, "0");

function ordinal(n: number): string {
  const v = n % 100;
  const end = v >= 11 && v <= 13 ? "th" : ["th", "st", "nd", "rd"][n % 10] ?? "th";
  return `${n}${end}`;
}

export function yearlyKind(title: string): YearlyKind {
  if (/birthday/i.test(title)) return "birthday";
  if (/anniversary/i.test(title)) return "anniversary";
  return "date";
}

// "Kathy turns 61", "1st anniversary", or the title when the year isn't known.
export function yearlyLabel(y: Yearly, year: number): string {
  const n = y.since ? year - y.since : 0;
  if (n <= 0) return y.title;
  const kind = yearlyKind(y.title);
  if (kind === "birthday") {
    const who = y.title.match(/^(.+?)['’]s?\s+birthday\b/i)?.[1]?.trim();
    return who ? `${who} turns ${n}` : `${y.title}, ${n}`;
  }
  if (kind === "anniversary") {
    const whose = y.title.match(/^(.+?['’]s?)\s+(?:wedding\s+)?anniversary\b/i)?.[1]?.trim();
    return whose ? `${whose} ${ordinal(n)} anniversary` : `${ordinal(n)} anniversary`;
  }
  return `${y.title}, ${n} years`;
}

// Its day in `year` (Feb 29 shows on Feb 28 when there isn't one).
function dayIn(y: Yearly, year: number): string {
  const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  const d = y.month === 2 && y.day === 29 && !leap ? 28 : y.day;
  return `${year}-${pad(y.month)}-${pad(d)}`;
}

export const YEARLY_STICKER: Record<YearlyKind, string> = { birthday: "cake", anniversary: "heart", date: "star" };

function mark(y: Yearly, year: number): YearlyMark {
  const kind = yearlyKind(y.title);
  return { id: y.id, day: dayIn(y, year), label: yearlyLabel(y, year), kind, sticker: y.sticker || YEARLY_STICKER[kind] };
}

// Nothing shows before the year it began.
const began = (y: Yearly, year: number) => !y.since || year >= y.since;

// The yearly dates on a day ("2027-08-17").
export function yearlyOn(list: Yearly[], day: string): YearlyMark[] {
  const year = Number(day.slice(0, 4));
  return list.filter((y) => began(y, year)).map((y) => mark(y, year)).filter((m) => m.day === day);
}

// Yearly dates from `start` up to (not including) `end`, in order.
export function yearlyBetween(list: Yearly[], start: string, end: string): YearlyMark[] {
  const out: YearlyMark[] = [];
  for (let year = Number(start.slice(0, 4)); year <= Number(end.slice(0, 4)); year++)
    for (const y of list.filter((y) => began(y, year))) {
      const m = mark(y, year);
      if (m.day >= start && m.day < end) out.push(m);
    }
  return out.sort((a, b) => a.day.localeCompare(b.day));
}
