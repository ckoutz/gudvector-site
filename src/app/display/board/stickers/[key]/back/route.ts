import { cookies } from "next/headers";
import { gvasEnv } from "@/lib/gvas";
import { DISPLAY_COOKIE, putBackBoardSticker } from "@/lib/household";

const NO_STORE = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" };

// A sticker from Recently removed goes back on the Pinboard where it was.
export async function POST(request: Request, { params }: { params: Promise<{ key: string }> }) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (!origin || !host || URL.parse(origin)?.host !== host) {
    return Response.json({ ok: false }, { status: 403, headers: NO_STORE });
  }
  const { key: sticker } = await params;
  if (!/^k-[A-Za-z0-9-]{1,40}$/.test(sticker)) return Response.json({ ok: false }, { status: 400, headers: NO_STORE });
  if (gvasEnv.mock) return Response.json({ ok: true }, { headers: NO_STORE });
  const key = (await cookies()).get(DISPLAY_COOKIE)?.value;
  if (!key) return Response.json({ ok: false }, { status: 401, headers: NO_STORE });
  const result = await putBackBoardSticker(key, sticker);
  return Response.json({ ok: result.ok, error: result.error }, { status: result.ok ? 200 : result.status, headers: NO_STORE });
}
