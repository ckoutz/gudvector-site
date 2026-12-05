import { cookies } from "next/headers";
import { gvasEnv } from "@/lib/gvas";
import { DISPLAY_COOKIE, groceryCall } from "@/lib/household";

const NO_STORE = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" };

// Adds lines to the shared grocery list for the paired screen. JSON { text }.
export async function POST(request: Request) {
  // Only this site's own display page may change the list.
  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (!origin || !host || URL.parse(origin)?.host !== host) {
    return Response.json({ ok: false }, { status: 403, headers: NO_STORE });
  }
  let text: unknown;
  try {
    ({ text } = (await request.json()) as { text?: unknown });
  } catch {}
  const clean = typeof text === "string" ? text.split(/\s+/).join(" ").trim() : "";
  if (!clean || clean.length > 200) return Response.json({ ok: false }, { status: 400, headers: NO_STORE });
  if (gvasEnv.mock) {
    const data = clean.split(",").map((t) => t.trim()).filter(Boolean).map((t, i) => ({ id: `g-${Date.now()}-${i}`, text: t.slice(0, 80), done_at: null }));
    return Response.json(data, { status: 201, headers: NO_STORE });
  }
  const key = (await cookies()).get(DISPLAY_COOKIE)?.value;
  if (!key) return Response.json({ ok: false }, { status: 401, headers: NO_STORE });
  const result = await groceryCall(key, "", { text: clean });
  if (result.ok) return Response.json(result.data, { status: 201, headers: NO_STORE });
  return Response.json({ ok: false }, { status: result.status, headers: NO_STORE });
}
