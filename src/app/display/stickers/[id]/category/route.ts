import { cookies } from "next/headers";
import { gvasEnv } from "@/lib/gvas";
import { DISPLAY_COOKIE, setMyStickerCategory } from "@/lib/household";

const NO_STORE = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" };
const ID = /^[0-9a-f]{32}$|^[0-9a-f-]{36}$/;

// Keep an Ours sticker in another category tab (a new name adds that tab).
export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (!origin || !host || URL.parse(origin)?.host !== host) {
    return Response.json({ ok: false }, { status: 403, headers: NO_STORE });
  }
  const { id } = await params;
  const body = (await request.json().catch(() => null)) as { category?: unknown } | null;
  const category = typeof body?.category === "string" ? body.category.trim().slice(0, 30) : "";
  if (!ID.test(id) || !category) return Response.json({ ok: false }, { status: 400, headers: NO_STORE });
  if (gvasEnv.mock) return Response.json({ ok: true }, { headers: NO_STORE });
  const key = (await cookies()).get(DISPLAY_COOKIE)?.value;
  if (!key) return Response.json({ ok: false }, { status: 401, headers: NO_STORE });
  const ok = await setMyStickerCategory(key, id, category);
  return Response.json({ ok }, { status: ok ? 200 : 400, headers: NO_STORE });
}
