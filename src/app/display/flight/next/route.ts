import { cookies } from "next/headers";
import { gvasEnv } from "@/lib/gvas";
import { DISPLAY_COOKIE, hideNextLegCall } from "@/lib/household";

const NO_STORE = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" };

function sameSite(request: Request) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  return !!origin && !!host && URL.parse(origin)?.host === host;
}

// Takes "This plane next" off the plane panel for good. JSON { id }.
export async function POST(request: Request) {
  if (!sameSite(request)) return Response.json({ ok: false }, { status: 403, headers: NO_STORE });
  const id = ((await request.json().catch(() => null)) as { id?: unknown } | null)?.id;
  if (typeof id !== "string" || !id || id.length > 80) return Response.json({ ok: false }, { status: 422, headers: NO_STORE });
  if (gvasEnv.mock) return new Response(null, { status: 204, headers: NO_STORE });
  const key = (await cookies()).get(DISPLAY_COOKIE)?.value;
  if (!key) return Response.json({ ok: false }, { status: 401, headers: NO_STORE });
  return (await hideNextLegCall(key, id)) ? new Response(null, { status: 204, headers: NO_STORE }) : Response.json({ ok: false }, { status: 503, headers: NO_STORE });
}
