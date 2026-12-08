import { cookies } from "next/headers";
import { gvasEnv } from "@/lib/gvas";
import { DISPLAY_COOKIE, setDayStickerLook } from "@/lib/household";

const NO_STORE = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" };
const ID = /^[0-9a-f-]{36}$/;

// How a sticker sits on one day (turned, sized and placed in the Day view's sticker zone).
export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (!origin || !host || URL.parse(origin)?.host !== host) {
    return Response.json({ ok: false }, { status: 403, headers: NO_STORE });
  }
  const { id } = await params;
  const body = (await request.json().catch(() => null)) as { day?: unknown; turn?: unknown; size?: unknown; x?: unknown; y?: unknown; nx?: unknown; ny?: unknown; every?: unknown } | null;
  const day = typeof body?.day === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.day) ? body.day : null;
  // Left out only on every day (a move alone keeps each day's turn and size).
  const every = body?.every === true;
  const turn = typeof body?.turn === "number" && Number.isInteger(body.turn) && Math.abs(body.turn) <= 180 ? body.turn : every && body?.turn === undefined ? undefined : null;
  const size = typeof body?.size === "number" && body.size >= 0.3 && body.size <= 1 ? body.size : every && body?.size === undefined ? undefined : null;
  // Where it sits in the sticker zone, 0-1 across the room left; none: its usual spot.
  const spot = (v: unknown) => (v === undefined || v === null ? null : typeof v === "number" && v >= 0 && v <= 1 ? v : undefined);
  const x = spot(body?.x), y = spot(body?.y);
  // Month and Week: nudged from the box corner, a share of its biggest there.
  const nudge = (v: unknown) => (v === undefined || v === null ? undefined : typeof v === "number" && Math.abs(v) <= 0.5 ? v : null);
  const nx = nudge(body?.nx), ny = nudge(body?.ny);
  if (!ID.test(id) || day === null || turn === null || size === null || x === undefined || y === undefined || nx === null || ny === null) return Response.json({ ok: false }, { status: 400, headers: NO_STORE });
  if (gvasEnv.mock) return Response.json({ ok: true }, { headers: NO_STORE });
  const key = (await cookies()).get(DISPLAY_COOKIE)?.value;
  if (!key) return Response.json({ ok: false }, { status: 401, headers: NO_STORE });
  const ok = await setDayStickerLook(key, id, { day, turn, size, x, y, nx, ny, every });
  return Response.json({ ok }, { status: ok ? 200 : 503, headers: NO_STORE });
}
