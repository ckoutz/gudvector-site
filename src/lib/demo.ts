// The hosted Oma demo (its own deployment): sample data only, no backend
// address or keys, open only through its link until OMA_DEMO_UNTIL.

export const DEMO_COOKIE = "oma_demo";

const code = process.env.OMA_DEMO_CODE ?? "";
const until = Date.parse(process.env.OMA_DEMO_UNTIL ?? "");

/** On only with a long random code and an end date. */
export const isDemo = code.length >= 16 && Number.isFinite(until);

/** The demo's made-up flight; the demo never looks up a real one. */
export const DEMO_FLIGHT = "DEMO101";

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

// Our names and the house's town and ZIP, in the samples, swapped for made-up ones.
const NAMES: Record<string, string> = {
  Cameron: "Alex",
  Cam: "Alex",
  Emily: "Riley",
  Murphy: "Biscuit",
  // Member ids (m-cam) end up in links and the page.
  cam: "alex",
  emily: "riley",
  murphy: "biscuit",
  Concord: "Pine Valley",
  "94518": "95000",
  "94520": "95000",
};
const NAMED = new RegExp(`\\b(${Object.keys(NAMES).join("|")})\\b`, "g");

/** Our names and town swapped for made-up ones (demo only). */
export function demoName(text: string): string {
  return process.env.OMA_DEMO === "1" ? text.replace(NAMED, (n) => NAMES[n]) : text;
}

/** The same swap through every string in sample data (demo only). */
export function demoNamed<T>(data: T): T {
  return process.env.OMA_DEMO === "1" ? (JSON.parse(demoName(JSON.stringify(data))) as T) : data;
}
