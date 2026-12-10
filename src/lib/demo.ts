// The hosted Oma demo (its own deployment): sample data only, no backend
// address or keys, open only through its link until OMA_DEMO_UNTIL.

export const DEMO_COOKIE = "oma_demo";

const code = process.env.OMA_DEMO_CODE ?? "";
const until = Date.parse(process.env.OMA_DEMO_UNTIL ?? "");

/** On only with a long random code and an end date. */
export const isDemo = code.length >= 16 && Number.isFinite(until);

/** When the demo link stops working. */
export const demoUntil = isDemo ? new Date(until) : null;

function same(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** Whether ``given`` (the link's code or the cookie) opens the demo now. */
export function demoOpen(given: string | undefined, now: number = Date.now()): boolean {
  return isDemo && !!given && same(given, code) && now < until;
}

const NAMES: Record<string, string> = { Cam: "Alex", Emily: "Riley", Murphy: "Biscuit" };
const NAMED = new RegExp(`\\b(${Object.keys(NAMES).join("|")})\\b`, "g");

/** Our first names swapped for made-up ones (demo only). */
export function demoName(text: string): string {
  return process.env.OMA_DEMO === "1" ? text.replace(NAMED, (n) => NAMES[n]) : text;
}

/** The same swap through every string in sample data (demo only). */
export function demoNamed<T>(data: T): T {
  return process.env.OMA_DEMO === "1" ? (JSON.parse(demoName(JSON.stringify(data))) as T) : data;
}
