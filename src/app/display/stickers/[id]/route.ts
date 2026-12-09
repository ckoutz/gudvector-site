import { cookies } from "next/headers";
import { gvasEnv } from "@/lib/gvas";
import { DISPLAY_COOKIE, fetchMySticker, removeMySticker } from "@/lib/household";

const NO_STORE = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" };
const ID = /^[0-9a-f]{32}$|^[0-9a-f-]{36}$/;

// A sticker texted in (its transparent PNG), only for the paired screen. ?size=board
// is its small copy for the board, outline and shadow drawn on; ?size=thumb that
// copy smaller still, for the sticker picker.
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const asked = new URL(request.url).searchParams.get("size");
  const size = asked === "board" || asked === "thumb" ? asked : "full";
  if (!ID.test(id) || gvasEnv.mock) return new Response(null, { status: 404, headers: NO_STORE });
  const key = (await cookies()).get(DISPLAY_COOKIE)?.value;
  if (!key) return new Response(null, { status: 401, headers: NO_STORE });
  const res = await fetchMySticker(key, id, size);
  if (!res) return new Response(null, { status: 404, headers: NO_STORE });
  return new Response(res.body, {
    headers: { "Content-Type": size === "full" ? "image/png" : "image/webp", "Cache-Control": "private, max-age=86400", "X-Robots-Tag": "noindex" },
  });
}

// Take a sticker out of Ours (the screen asks Yes first); board copies stay up.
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
