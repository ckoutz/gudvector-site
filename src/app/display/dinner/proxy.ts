import { cookies } from "next/headers";
import { gvasEnv } from "@/lib/gvas";
import { DISPLAY_COOKIE, dinnerCall } from "@/lib/household";

export const NO_STORE = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" };

// Only this site's own display pages may vote or change the setup.
export function sameSite(request: Request): boolean {
  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  return !!origin && !!host && URL.parse(origin)?.host === host;
}

export async function forward(method: "GET" | "POST" | "PUT", path: "vote" | "setup", body?: unknown): Promise<Response> {
  if (gvasEnv.mock) return Response.json({ ok: false }, { status: 404, headers: NO_STORE });
  const key = (await cookies()).get(DISPLAY_COOKIE)?.value;
  if (!key) return Response.json({ ok: false }, { status: 401, headers: NO_STORE });
  const result = await dinnerCall(key, method, path, body);
  if (result.ok) return Response.json(result.data, { headers: NO_STORE });
  return Response.json({ ok: false }, { status: result.status, headers: NO_STORE });
}
