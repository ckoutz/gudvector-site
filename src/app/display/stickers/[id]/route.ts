import { cookies } from "next/headers";
import { gvasEnv } from "@/lib/gvas";
import { DISPLAY_COOKIE, fetchMySticker, removeMySticker } from "@/lib/household";

const NO_STORE = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" };
const ID = /^[0-9a-f]{32}$|^[0-9a-f-]{36}$/;

// A sticker texted in (its transparent PNG), only for the paired screen. ?size=board
// is its small copy for the board, outline and shadow drawn on. A sticker's picture
// never changes, so the screen keeps it for good.
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const size = new URL(request.url).searchParams.get("size") === "board" ? "board" : "full";
  if (!ID.test(id) || gvasEnv.mock) return new Response(null, { status: 404, headers: NO_STORE });
  const key = (await cookies()).get(DISPLAY_COOKIE)?.value;
  if (!key) return new Response(null, { status: 401, headers: NO_STORE });
  const res = await fetchMySticker(key, id, size);
  if (!res) return new Response(null, { status: 404, headers: NO_STORE });
  return new Response(res.body, {
    headers: { "Content-Type": size === "board" ? "image/webp" : "image/png", "Cache-Control": "private, max-age=31536000, immutable", "X-Robots-Tag": "noindex" },
  });
}

// Take a sticker out of Mine (the screen asks Yes first); board copies stay up.
export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (!origin || !host || URL.parse(origin)?.host !== host) {
    return Response.json({ ok: false }, { status: 403, headers: NO_STORE });
  }
  const { id } = await params;
  if (!ID.test(id)) return Response.json({ ok: false }, { status: 400, headers: NO_STORE });
  if (gvasEnv.mock) return Response.json({ ok: true }, { headers: NO_STORE });
  const key = (await cookies()).get(DISPLAY_COOKIE)?.value;
  if (!key) return Response.json({ ok: false }, { status: 401, headers: NO_STORE });
  const ok = await removeMySticker(key, id);
  return Response.json({ ok }, { status: ok ? 200 : 404, headers: NO_STORE });
}
