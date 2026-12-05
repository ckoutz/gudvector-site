import { cookies } from "next/headers";
import { gvasEnv } from "@/lib/gvas";
import { changeEvent, DISPLAY_COOKIE } from "@/lib/household";

const NO_STORE = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" };

// Changes an event the screen shows (Family and allowed calendars; GVAS checks).
export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (!origin || !host || URL.parse(origin)?.host !== host) {
    return Response.json({ ok: false }, { status: 403, headers: NO_STORE });
  }
  let body: Record<string, unknown> = {};
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {}
  const text = (v: unknown, max: number) => (v === undefined || v === null ? "" : typeof v === "string" && v.length <= max ? v.trim() : undefined);
  const title = typeof body.title === "string" ? body.title.split(/\s+/).join(" ").trim() : "";
  const day = typeof body.day === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.day) ? body.day : null;
  const time = body.time === null || body.time === undefined ? null : typeof body.time === "string" && /^\d{2}:\d{2}$/.test(body.time) ? body.time : undefined;
  const minutes = body.minutes === undefined ? 60 : Number.isInteger(body.minutes) && (body.minutes as number) >= 5 && (body.minutes as number) <= 1440 ? (body.minutes as number) : undefined;
  const member = typeof body.member_id === "string" && body.member_id.length <= 64 ? body.member_id : null;
  const ref = typeof body.ref === "string" && body.ref.length <= 1024 ? body.ref : null;
  const location = text(body.location, 1024);
  const notes = text(body.notes, 8000);
  if (!title || title.length > 120 || !day || time === undefined || minutes === undefined || !member || !ref || location === undefined || notes === undefined) {
    return Response.json({ ok: false, error: "Fill in a name and a day." }, { status: 400, headers: NO_STORE });
  }
  if (gvasEnv.mock) return Response.json({ when: time ? `${day} ${time}` : `${day}, all day` }, { headers: NO_STORE });
  const key = (await cookies()).get(DISPLAY_COOKIE)?.value;
  if (!key) return Response.json({ ok: false }, { status: 401, headers: NO_STORE });
  const result = await changeEvent(key, { member_id: member, ref, title, day, time, minutes, location, notes });
  if (result.ok) return Response.json(result.data, { headers: NO_STORE });
  return Response.json({ ok: false, error: result.error }, { status: result.status, headers: NO_STORE });
}
