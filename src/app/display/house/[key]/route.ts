import { cookies } from "next/headers";
import { gvasEnv } from "@/lib/gvas";
import { DISPLAY_COOKIE } from "@/lib/household";
import { tickHouseJob } from "@/lib/screen";

const NO_STORE = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" };

// Ticks a house job done today (or back) from Due soon. Body: { done: boolean }.
export async function POST(request: Request, { params }: { params: Promise<{ key: string }> }) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (!origin || !host || URL.parse(origin)?.host !== host) {
    return Response.json({ ok: false }, { status: 403, headers: NO_STORE });
  }
  const { key: job } = await params;
  let done: unknown;
  try {
    done = ((await request.json()) as { done?: unknown }).done;
  } catch {}
  if (!job || job.length > 40 || typeof done !== "boolean") {
    return Response.json({ ok: false }, { status: 400, headers: NO_STORE });
  }
  const doneAt = (on: boolean) => (on ? new Date().toISOString() : null);
  if (gvasEnv.mock) return Response.json({ done_at: doneAt(done) }, { headers: NO_STORE });
  const key = (await cookies()).get(DISPLAY_COOKIE)?.value;
  if (!key) return Response.json({ ok: false }, { status: 401, headers: NO_STORE });
  const result = await tickHouseJob(key, job, done);
  if (result.ok) return Response.json({ done_at: doneAt(result.done) }, { headers: NO_STORE });
  const status = result.status === 401 ? 401 : result.status === 404 ? 404 : 503;
  return Response.json({ ok: false }, { status, headers: NO_STORE });
}
