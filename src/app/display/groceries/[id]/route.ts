import { cookies } from "next/headers";
import { gvasEnv } from "@/lib/gvas";
import { DISPLAY_COOKIE, groceryCall } from "@/lib/household";

const NO_STORE = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" };

// Checks a grocery line off or back on ({ done }), or with id "clear" takes the checked lines off.
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (!origin || !host || URL.parse(origin)?.host !== host) {
    return Response.json({ ok: false }, { status: 403, headers: NO_STORE });
  }
  const { id } = await params;
  let done: unknown = null;
  try {
    done = ((await request.json()) as { done?: unknown }).done;
  } catch {}
  if (!id || id.length > 128 || (id !== "clear" && typeof done !== "boolean")) {
    return Response.json({ ok: false }, { status: 400, headers: NO_STORE });
  }
  if (gvasEnv.mock) return Response.json({ id, done_at: done ? new Date().toISOString() : null }, { headers: NO_STORE });
  const key = (await cookies()).get(DISPLAY_COOKIE)?.value;
  if (!key) return Response.json({ ok: false }, { status: 401, headers: NO_STORE });
  const result = await groceryCall(key, id, id === "clear" ? {} : { done });
  if (result.ok) return Response.json(result.data ?? { ok: true }, { headers: NO_STORE });
  return Response.json({ ok: false }, { status: result.status, headers: NO_STORE });
}
