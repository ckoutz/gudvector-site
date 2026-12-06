import { cookies } from "next/headers";
import { gvasEnv } from "@/lib/gvas";
import { undoClearStatus, DISPLAY_COOKIE } from "@/lib/household";

const NO_STORE = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" };

// Puts back a status this screen just took off, while "Removed. Undo" shows.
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
  const token = typeof body.undo === "string" && body.undo.length <= 64 ? body.undo : null;
  if (!token) return Response.json({ ok: false }, { status: 400, headers: NO_STORE });
  if (gvasEnv.mock) return new Response(null, { status: 204, headers: NO_STORE });
  const key = (await cookies()).get(DISPLAY_COOKIE)?.value;
  if (!key) return Response.json({ ok: false }, { status: 401, headers: NO_STORE });
  const status = await undoClearStatus(key, token);
  if (status === 204) return new Response(null, { status: 204, headers: NO_STORE });
  return Response.json({ ok: false }, { status, headers: NO_STORE });
}
