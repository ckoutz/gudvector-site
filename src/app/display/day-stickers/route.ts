import { cookies } from "next/headers";
import { gvasEnv } from "@/lib/gvas";
import { DISPLAY_COOKIE, putDaySticker } from "@/lib/household";

const NO_STORE = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" };
const DAY = /^\d{4}-\d{2}-\d{2}$/;

// Puts a sticker on a calendar day, kept by Oma (never in Google).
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
  const day = typeof body.day === "string" && DAY.test(body.day) ? body.day : null;
  const kind = typeof body.kind === "string" && body.kind.trim() && body.kind.length <= 40 ? body.kind : null;
  if (!day || !kind) return Response.json({ ok: false }, { status: 400, headers: NO_STORE });
  const everyMonth = body.every_month === true;
  const everyYear = body.every_year === true && !everyMonth;
  if (gvasEnv.mock) {
    const [y, m, d] = day.split("-").map(Number);
    const repeat = everyMonth ? "month" : everyYear ? "year" : null;
    return Response.json({ id: crypto.randomUUID(), year: everyYear ? null : y, month: m, day: d, kind, repeat, skips: [] }, { status: 201, headers: NO_STORE });
  }
  const key = (await cookies()).get(DISPLAY_COOKIE)?.value;
  if (!key) return Response.json({ ok: false }, { status: 401, headers: NO_STORE });
  const put = await putDaySticker(key, { day, kind, every_year: everyYear, every_month: everyMonth });
  if (put.sticker) return Response.json(put.sticker, { status: 201, headers: NO_STORE });
  return Response.json({ ok: false, error: put.error }, { status: put.status, headers: NO_STORE });
}
