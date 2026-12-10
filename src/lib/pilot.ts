// The pilot family's setup page talks to the pilot backend through this
// site's own route, with the key from the one-time signup link in a cookie.
import { gvasEnv } from "./gvas";

export { isPilot } from "./pilot-flag";

export const PILOT_COOKIE = "oma_pilot_setup";

const KEY = /^[A-Za-z0-9_-]{43}$/;
const ID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const SETUP = new RegExp(`^setup(?:/members(?:/${ID}/telegram)?|/home|/chores(?:/${ID})?|/screen)?$`);

export function validKey(key: string | undefined): key is string {
  return !!key && KEY.test(key);
}

/** Only the setup API's own paths are passed on. */
export function setupPath(path: string): boolean {
  return SETUP.test(path);
}

export type PilotReply = { status: number; body: unknown };

export async function pilotApi(path: string, method: string, key?: string, body?: string): Promise<PilotReply> {
  if (!gvasEnv.apiUrl) return { status: 503, body: { detail: "Oma isn't set up here yet." } };
  try {
    const res = await fetch(`${gvasEnv.apiUrl}/v1/pilot/${path}`, {
      method,
      headers: { "Content-Type": "application/json", ...(key ? { Authorization: `Bearer ${key}` } : {}) },
      body,
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    const text = await res.text();
    let parsed: unknown = null;
    try {
      parsed = text ? JSON.parse(text) : null;
    } catch {
      parsed = null;
    }
    return { status: res.status, body: parsed };
  } catch {
    return { status: 503, body: { detail: "Oma isn't reachable right now; try again." } };
  }
}
