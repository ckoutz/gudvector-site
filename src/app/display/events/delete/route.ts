import { cookies } from "next/headers";
import { gvasEnv } from "@/lib/gvas";
import { deleteEvent, DISPLAY_COOKIE } from "@/lib/household";

const NO_STORE = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" };

// Deletes an event the screen shows, in Google (Family and allowed calendars; GVAS checks).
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
  const member = typeof body.member_id === "string" && body.member_id.length <= 64 ? body.member_id : null;
  const ref = typeof body.ref === "string" && body.ref.length <= 1024 ? body.ref : null;
  if (!member || !ref) return Response.json({ ok: false }, { status: 400, headers: NO_STORE });
  if (gvasEnv.mock) return new Response(null, { status: 204, headers: NO_STORE });
  const key = (await cookies()).get(DISPLAY_COOKIE)?.value;
  if (!key) return Response.json({ ok: false }, { status: 401, headers: NO_STORE });
  const status = await deleteEvent(key, { member_id: member, ref });
  if (status === 204) return new Response(null, { status: 204, headers: NO_STORE });
  return Response.json({ ok: false }, { status, headers: NO_STORE });
}
