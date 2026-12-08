import { cookies } from "next/headers";
import { gvasEnv } from "@/lib/gvas";
import { DISPLAY_COOKIE, takeDownDaySticker } from "@/lib/household";

const NO_STORE = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" };
const ID = /^[0-9a-f-]{36}$/;

// Takes a sticker off its day (the screen asks Yes first); ?only=YYYY-MM-DD takes a
// repeating one off just that day.
export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (!origin || !host || URL.parse(origin)?.host !== host) {
    return Response.json({ ok: false }, { status: 403, headers: NO_STORE });
  }
  const { id } = await params;
  const only = new URL(request.url).searchParams.get("only");
  if (!ID.test(id) || (only !== null && !/^\d{4}-\d{2}-\d{2}$/.test(only))) return Response.json({ ok: false }, { status: 400, headers: NO_STORE });
  if (gvasEnv.mock) return Response.json({ ok: true }, { headers: NO_STORE });
  const key = (await cookies()).get(DISPLAY_COOKIE)?.value;
  if (!key) return Response.json({ ok: false }, { status: 401, headers: NO_STORE });
  const ok = await takeDownDaySticker(key, id, only ?? undefined);
  return Response.json({ ok }, { status: ok ? 200 : 503, headers: NO_STORE });
}
