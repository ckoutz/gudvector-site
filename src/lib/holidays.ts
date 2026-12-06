// Holidays shown on the counter screen, worked out by rule so they roll forward
// every year. Display only: they're never written to anyone's calendar.

const pad = (n: number) => String(n).padStart(2, "0");
const ymd = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;

// The nth weekday (0 = Sunday) of a month; n = -1 for the last one.
function nth(y: number, m: number, weekday: number, n: number): string {
  if (n > 0) {
    const first = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
    return ymd(y, m, 1 + ((weekday - first + 7) % 7) + 7 * (n - 1));
  }
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const last = new Date(Date.UTC(y, m - 1, days)).getUTCDay();
  return ymd(y, m, days - ((last - weekday + 7) % 7));
}

// Western Easter (Anonymous Gregorian algorithm).
function easter(y: number): string {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100;
  const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  return ymd(y, month, ((h + l - 7 * m + 114) % 31) + 1);
}

const years = new Map<number, Map<string, string>>();

function ofYear(y: number): Map<string, string> {
  let found = years.get(y);
  if (found) return found;
  const list: [string, string][] = [
    [ymd(y, 1, 1), "New Year's Day"],
    [nth(y, 1, 1, 3), "Martin Luther King Jr. Day"],
    [ymd(y, 2, 14), "Valentine's Day"],
    [nth(y, 2, 1, 3), "Presidents' Day"],
    [ymd(y, 3, 17), "St. Patrick's Day"],
    [easter(y), "Easter"],
    [nth(y, 5, 0, 2), "Mother's Day"],
    [nth(y, 5, 1, -1), "Memorial Day"],
    [nth(y, 6, 0, 3), "Father's Day"],
    [ymd(y, 6, 19), "Juneteenth"],
    [ymd(y, 7, 4), "Independence Day"],
    [nth(y, 9, 1, 1), "Labor Day"],
    [nth(y, 10, 1, 2), "Columbus Day"],
    [ymd(y, 10, 31), "Halloween"],
    [ymd(y, 11, 11), "Veterans Day"],
    [nth(y, 11, 4, 4), "Thanksgiving"],
    [ymd(y, 12, 24), "Christmas Eve"],
    [ymd(y, 12, 25), "Christmas"],
    [ymd(y, 12, 31), "New Year's Eve"],
  ];
  // Two on one day (Father's Day on June 19) share the label.
  found = new Map<string, string>();
  for (const [day, name] of list) found.set(day, found.has(day) ? `${found.get(day)} · ${name}` : name);
  years.set(y, found);
  return found;
}

// The holiday on a day ("2026-12-25"), or null.
export function holidayOn(day: string): string | null {
  return ofYear(Number(day.slice(0, 4))).get(day) ?? null;
}

// Holidays from `start` up to (not including) `end`, in order.
export function holidaysBetween(start: string, end: string): { day: string; name: string }[] {
  const out: { day: string; name: string }[] = [];
  for (let y = Number(start.slice(0, 4)); y <= Number(end.slice(0, 4)); y++)
    for (const [day, name] of ofYear(y)) if (day >= start && day < end) out.push({ day, name });
  return out.sort((a, b) => a.day.localeCompare(b.day));
}
