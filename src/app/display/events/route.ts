import { cookies } from "next/headers";
import { gvasEnv } from "@/lib/gvas";
import { addEvent, DISPLAY_COOKIE } from "@/lib/household";

const NO_STORE = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" };

// Adds a new event to a family calendar for the paired screen (add only).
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
  const title = typeof body.title === "string" ? body.title.split(/\s+/).join(" ").trim() : "";
  const day = typeof body.day === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.day) ? body.day : null;
  const time = body.time === null || body.time === undefined ? null : typeof body.time === "string" && /^\d{2}:\d{2}$/.test(body.time) ? body.time : undefined;
  const minutes = body.minutes === undefined ? 60 : Number.isInteger(body.minutes) && (body.minutes as number) >= 5 && (body.minutes as number) <= 1440 ? (body.minutes as number) : undefined;
  const location = typeof body.location === "string" && body.location.length <= 1024 ? body.location.trim() : "";
  const notes = typeof body.notes === "string" && body.notes.length <= 8000 ? body.notes.trim() : "";
  const member = body.member_id === null || body.member_id === undefined ? null : typeof body.member_id === "string" && body.member_id.length <= 64 ? body.member_id : undefined;
  if (!title || title.length > 120 || !day || time === undefined || minutes === undefined || member === undefined) {
    return Response.json({ ok: false, error: "Fill in a name and a day." }, { status: 400, headers: NO_STORE });
  }
  if (gvasEnv.mock) {
    const when = time ? `${day} ${time}` : `${day}, all day`;
    return Response.json(
      { id: `sample-${day}-${time ?? "all"}`, calendar: member ? "their calendar" : "the Family calendar", title, when, undo_until: new Date(Date.now() + 300_000).toISOString() },
      { status: 201, headers: NO_STORE },
    );
  }
  const key = (await cookies()).get(DISPLAY_COOKIE)?.value;
  if (!key) return Response.json({ ok: false }, { status: 401, headers: NO_STORE });
  const result = await addEvent(key, { title, day, time, minutes, member_id: member, location, notes });
  if (result.ok) return Response.json(result.data, { status: 201, headers: NO_STORE });
  return Response.json({ ok: false, error: result.error }, { status: result.status, headers: NO_STORE });
}
