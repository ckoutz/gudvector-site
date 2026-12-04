import { cookies } from "next/headers";
import { DISPLAY_COOKIE, fetchDisplay } from "@/lib/household";

// Turns the one-time link (#key=... in the address, never sent to a server
// log) into an httpOnly cookie for this screen. The key is checked with GVAS
// first, so a mistyped or revoked link stores nothing.
export async function POST(request: Request) {
  // Only this site's own link page may pair a screen.
  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (!origin || !host || URL.parse(origin)?.host !== host) {
    return Response.json({ ok: false }, { status: 403 });
  }
  let key = "";
  try {
    const body = (await request.json()) as { key?: unknown };
    key = typeof body.key === "string" ? body.key.trim() : "";
  } catch {}
  if (!key || key.length > 128) return Response.json({ ok: false }, { status: 400 });
  const today = new Date().toISOString().slice(0, 10);
  const tomorrow = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
  const check = await fetchDisplay(key, today, tomorrow);
  if (!check.ok) {
    const status = check.status === "unauthorized" ? 401 : 503;
    return Response.json({ ok: false }, { status });
  }
  const store = await cookies();
  store.set(DISPLAY_COOKIE, key, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/display",
    maxAge: 400 * 24 * 60 * 60,
  });
  return Response.json({ ok: true });
}
