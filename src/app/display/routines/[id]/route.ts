import { cookies } from "next/headers";
import { gvasEnv } from "@/lib/gvas";
import { DISPLAY_COOKIE, saveChore } from "@/lib/household";

const NO_STORE = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" };

// Ticks today's recurring chore (or unticks it) for the paired screen. Body: { done: boolean }.
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  // Only this site's own display page may change chores.
  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (!origin || !host || URL.parse(origin)?.host !== host) {
    return Response.json({ ok: false }, { status: 403, headers: NO_STORE });
  }
  const { id } = await params;
  let done: unknown;
  try {
    done = ((await request.json()) as { done?: unknown }).done;
  } catch {}
  if (!id || id.length > 128 || typeof done !== "boolean") {
    return Response.json({ ok: false }, { status: 400, headers: NO_STORE });
  }
  // Previews tick locally and never call this; answer like GVAS if they do.
  if (gvasEnv.mock) return Response.json({ id, done_at: done ? new Date().toISOString() : null }, { headers: NO_STORE });
  const key = (await cookies()).get(DISPLAY_COOKIE)?.value;
  if (!key) return Response.json({ ok: false }, { status: 401, headers: NO_STORE });
  const result = await saveChore(key, id, done, "routines");
  if (result.ok) return Response.json(result.data, { headers: NO_STORE });
  return Response.json({ ok: false }, { status: result.status === "unauthorized" ? 401 : 503, headers: NO_STORE });
}
