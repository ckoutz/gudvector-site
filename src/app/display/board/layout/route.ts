import { cookies } from "next/headers";
import { gvasEnv } from "@/lib/gvas";
import { type BoardBox, type BoardSticker, DISPLAY_COOKIE, saveBoardLayout, takeDownBoardStickers } from "@/lib/household";

const NO_STORE = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" };

function boxesOf(body: unknown): Record<string, BoardBox> | null {
  const boxes = (body as { boxes?: unknown } | null)?.boxes;
  if (!boxes || typeof boxes !== "object" || Array.isArray(boxes)) return null;
  const entries = Object.entries(boxes);
  // Up to 60 cards and stickies plus 30 stickers.
  if (entries.filter(([k]) => !k.startsWith("k-")).length > 60 || entries.filter(([k]) => k.startsWith("k-")).length > 30) return null;
  const ok = entries.every(([k, v]) => /^[a-z]-[A-Za-z0-9-]{1,80}$/.test(k) && Array.isArray(v) && v.length === 4 && v.every((n) => typeof n === "number" && Number.isFinite(n)));
  return ok ? (boxes as Record<string, BoardBox>) : null;
}

const KEY = /^[a-z]-[A-Za-z0-9-]{1,80}$/;

function orderOf(body: unknown): string[] | null {
  const order = (body as { order?: unknown } | null)?.order ?? [];
  return Array.isArray(order) && order.length <= 60 && order.every((k) => typeof k === "string" && KEY.test(k)) ? order : null;
}

// Stickers: left out by a screen that doesn't send them (then the saved ones stay).
function stickersOf(body: unknown): Record<string, BoardSticker> | null | undefined {
  const stickers = (body as { stickers?: unknown } | null)?.stickers;
  if (stickers === undefined) return undefined;
  if (!stickers || typeof stickers !== "object" || Array.isArray(stickers)) return null;
  const entries = Object.entries(stickers);
  const ok = entries.length <= 30 && entries.every(([k, v]) => /^k-[A-Za-z0-9-]{1,40}$/.test(k) && typeof v === "object" && v !== null && typeof (v as BoardSticker).kind === "string" && (v as BoardSticker).kind.length > 0 && (v as BoardSticker).kind.length <= 40 && Number.isFinite((v as BoardSticker).turn));
  return ok ? Object.fromEntries(entries.map(([k, v]) => [k, { kind: (v as BoardSticker).kind, turn: (v as BoardSticker).turn }])) : null;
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
  const stickers = stickersOf(body);
  if (!boxes || !order || stickers === null) return Response.json({ ok: false }, { status: 400, headers: NO_STORE });
  if (gvasEnv.mock) return Response.json({ ok: true }, { headers: NO_STORE });
  const key = (await cookies()).get(DISPLAY_COOKIE)?.value;
  if (!key) return Response.json({ ok: false }, { status: 401, headers: NO_STORE });
  const goneIn = (body as { gone?: unknown } | null)?.gone;
  const gone = Array.isArray(goneIn) ? goneIn.filter((k): k is string => typeof k === "string" && /^k-[A-Za-z0-9-]{1,40}$/.test(k)).slice(0, 60) : [];
  const ok = await saveBoardLayout(key, boxes, order, stickers, gone);
  return Response.json({ ok }, { status: ok ? 200 : 503, headers: NO_STORE });
}

// Taken-down stickers the screen couldn't save with the whole board, sent on their own.
export async function DELETE(request: Request) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (!origin || !host || URL.parse(origin)?.host !== host) {
    return Response.json({ ok: false }, { status: 403, headers: NO_STORE });
  }
  const goneIn = ((await request.json().catch(() => null)) as { gone?: unknown } | null)?.gone;
  const gone = Array.isArray(goneIn) ? goneIn.filter((k): k is string => typeof k === "string" && /^k-[A-Za-z0-9-]{1,40}$/.test(k)).slice(0, 60) : [];
  if (!gone.length) return Response.json({ ok: false }, { status: 400, headers: NO_STORE });
  if (gvasEnv.mock) return Response.json({ ok: true }, { headers: NO_STORE });
  const key = (await cookies()).get(DISPLAY_COOKIE)?.value;
  if (!key) return Response.json({ ok: false }, { status: 401, headers: NO_STORE });
  const ok = await takeDownBoardStickers(key, gone);
  return Response.json({ ok }, { status: ok ? 200 : 503, headers: NO_STORE });
}
