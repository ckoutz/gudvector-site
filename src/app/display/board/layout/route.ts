import { cookies } from "next/headers";
import { gvasEnv } from "@/lib/gvas";
import { type BoardBox, DISPLAY_COOKIE, saveBoardLayout } from "@/lib/household";

const NO_STORE = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" };

function boxesOf(body: unknown): Record<string, BoardBox> | null {
  const boxes = (body as { boxes?: unknown } | null)?.boxes;
  if (!boxes || typeof boxes !== "object" || Array.isArray(boxes)) return null;
  const entries = Object.entries(boxes);
  if (entries.length > 60) return null;
  const ok = entries.every(([k, v]) => /^[a-z]-[A-Za-z0-9-]{1,80}$/.test(k) && Array.isArray(v) && v.length === 4 && v.every((n) => typeof n === "number" && Number.isFinite(n)));
  return ok ? (boxes as Record<string, BoardBox>) : null;
}

const KEY = /^[a-z]-[A-Za-z0-9-]{1,80}$/;

function orderOf(body: unknown): string[] | null {
  const order = (body as { order?: unknown } | null)?.order ?? [];
  return Array.isArray(order) && order.length <= 60 && order.every((k) => typeof k === "string" && KEY.test(k)) ? order : null;
}

// Where the cork board's cards and stickies were moved to, for this household.
export async function PUT(request: Request) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (!origin || !host || URL.parse(origin)?.host !== host) {
    return Response.json({ ok: false }, { status: 403, headers: NO_STORE });
  }
  const body = await request.json().catch(() => null);
  const boxes = boxesOf(body);
  const order = orderOf(body);
  if (!boxes || !order) return Response.json({ ok: false }, { status: 400, headers: NO_STORE });
  if (gvasEnv.mock) return Response.json({ ok: true }, { headers: NO_STORE });
  const key = (await cookies()).get(DISPLAY_COOKIE)?.value;
  if (!key) return Response.json({ ok: false }, { status: 401, headers: NO_STORE });
  const ok = await saveBoardLayout(key, boxes, order);
  return Response.json({ ok }, { status: ok ? 200 : 503, headers: NO_STORE });
}
