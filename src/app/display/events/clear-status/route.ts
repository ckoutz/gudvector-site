import { cookies } from "next/headers";
import { gvasEnv } from "@/lib/gvas";
import { clearStatus, DISPLAY_COOKIE } from "@/lib/household";

const NO_STORE = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" };

// Takes a status off Google: the whole range, or just `day` (Family and allowed calendars; GVAS checks).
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
  const day = typeof body.day === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.day) ? body.day : null;
  if (!member || !ref || (body.day != null && !day)) return Response.json({ ok: false }, { status: 400, headers: NO_STORE });
  if (gvasEnv.mock) return Response.json({ undo: "mock", title: "" }, { headers: NO_STORE });
  const key = (await cookies()).get(DISPLAY_COOKIE)?.value;
  if (!key) return Response.json({ ok: false }, { status: 401, headers: NO_STORE });
  const result = await clearStatus(key, { member_id: member, ref, day });
  if (result.status === 200) return Response.json({ undo: result.undo, title: result.title }, { headers: NO_STORE });
  return Response.json({ ok: false, error: result.error }, { status: result.status, headers: NO_STORE });
}
