import { cookies } from "next/headers";
import { gvasEnv } from "@/lib/gvas";
import { DISPLAY_COOKIE, listTimers, startTimer } from "@/lib/household";

const NO_STORE = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" };

// The paired screen's running timers, checked every few seconds while one runs, so a
// timer stopped by text stops ringing here too.
export async function GET() {
  if (gvasEnv.mock) return Response.json(null, { status: 204, headers: NO_STORE });
  const key = (await cookies()).get(DISPLAY_COOKIE)?.value;
  if (!key) return Response.json({ ok: false }, { status: 401, headers: NO_STORE });
  const result = await listTimers(key);
  if (result.ok) return Response.json(result.data, { headers: NO_STORE });
  return Response.json({ ok: false }, { status: result.status, headers: NO_STORE });
}

// Starts a kitchen timer for the paired screen. JSON { label, seconds }.
export async function POST(request: Request) {
  // Only this site's own display page may start timers.
  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (!origin || !host || URL.parse(origin)?.host !== host) {
    return Response.json({ ok: false }, { status: 403, headers: NO_STORE });
  }
  let label: unknown;
  let seconds: unknown;
  let textTo: unknown;
  try {
    ({ label, seconds, text_to: textTo } = (await request.json()) as { label?: unknown; seconds?: unknown; text_to?: unknown });
  } catch {}
  // Members to text when it ends; GVAS texts only those who said YES.
  const people = Array.isArray(textTo) ? textTo.filter((id): id is string => typeof id === "string" && /^[0-9a-f-]{36}$/i.test(id)).slice(0, 8) : [];
  const name = typeof label === "string" ? label.split(/\s+/).join(" ").trim().slice(0, 40) : "";
  if (typeof seconds !== "number" || !Number.isInteger(seconds) || seconds < 1 || seconds > 12 * 3600) {
    return Response.json({ ok: false }, { status: 400, headers: NO_STORE });
  }
  if (gvasEnv.mock) {
    const ends = new Date(Date.now() + seconds * 1000).toISOString();
    return Response.json({ id: `t-${Date.now()}`, label: name || "Timer", seconds, ends_at: ends }, { status: 201, headers: NO_STORE });
  }
  const key = (await cookies()).get(DISPLAY_COOKIE)?.value;
  if (!key) return Response.json({ ok: false }, { status: 401, headers: NO_STORE });
  const result = await startTimer(key, name, seconds, people);
  if (result.ok) return Response.json(result.data, { status: 201, headers: NO_STORE });
  return Response.json({ ok: false }, { status: result.status, headers: NO_STORE });
}
