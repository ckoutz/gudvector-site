import { cookies } from "next/headers";
import { isDemo } from "@/lib/demo";
import { gvasEnv } from "@/lib/gvas";
import { DISPLAY_COOKIE, flightCall } from "@/lib/household";

const NO_STORE = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" };

// Mock mode keeps one made-up flight in memory so the panel can be tried; the
// demo always shows the same made-up one and never looks up a real flight.
let mockFlight: string | null = null;
const DEMO_FLIGHT = "DEMO101";

function mockLive() {
  const day = new Date().toISOString().slice(0, 10);
  const sign = isDemo ? DEMO_FLIGHT : mockFlight;
  if (!sign) return { flight: null, found: false, airborne: false, altitude_ft: null, speed_kt: null, heading: null, latitude: null, longitude: null, seen_at: null };
  return { flight: { callsign: sign, day }, found: true, airborne: true, altitude_ft: 41000, speed_kt: 480, heading: 200, latitude: 33.6, longitude: -77.4, seen_at: new Date(Date.now() - 20_000).toISOString() };
}

function sameSite(request: Request) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  return !!origin && !!host && URL.parse(origin)?.host === host;
}

async function call(method: "GET" | "PUT" | "DELETE", body?: { flight: string }) {
  const key = (await cookies()).get(DISPLAY_COOKIE)?.value;
  if (!key) return Response.json({ ok: false }, { status: 401, headers: NO_STORE });
  const result = await flightCall(key, method, body);
  if (result.ok) return result.data === null ? new Response(null, { status: 204, headers: NO_STORE }) : Response.json(result.data, { headers: NO_STORE });
  return Response.json({ ok: false, error: result.error }, { status: result.status, headers: NO_STORE });
}

// Where Cam's plane is now (free OpenSky data, cached a minute on the server).
export async function GET() {
  if (gvasEnv.mock) return Response.json(mockLive(), { headers: NO_STORE });
  return call("GET");
}

// The flight number typed in the plane panel. JSON { flight }.
export async function PUT(request: Request) {
  if (!sameSite(request)) return Response.json({ ok: false }, { status: 403, headers: NO_STORE });
  const flight = ((await request.json().catch(() => null)) as { flight?: unknown } | null)?.flight;
  const clean = typeof flight === "string" ? flight.trim() : "";
  if (clean.length < 2 || clean.length > 20) return Response.json({ ok: false, error: "Type a flight number like EJA917." }, { status: 422, headers: NO_STORE });
  if (gvasEnv.mock) {
    const typed = clean.replace(/[\s-]/g, "").toUpperCase();
    const sign = /^\d{1,4}QS$/.test(typed) ? `N${typed}` : /^\d{1,4}$/.test(typed) ? `EJA${typed}` : typed;
    if (!/^(?:[A-Z]{3}\d{1,4}[A-Z]{0,2}|N\d{1,5}[A-Z]{0,2})$/.test(sign)) return Response.json({ ok: false, error: "That doesn't look like a flight number; try one like EJA917." }, { status: 422, headers: NO_STORE });
    // Demo visitors share one server, so the demo keeps nobody's typing.
    if (!isDemo) mockFlight = sign;
    return Response.json({ callsign: isDemo ? DEMO_FLIGHT : sign, day: new Date().toISOString().slice(0, 10) }, { headers: NO_STORE });
  }
  return call("PUT", { flight: clean });
}

// Takes today's flight off the screen.
export async function DELETE(request: Request) {
  if (!sameSite(request)) return Response.json({ ok: false }, { status: 403, headers: NO_STORE });
  if (gvasEnv.mock) {
    if (!isDemo) mockFlight = null;
    return new Response(null, { status: 204, headers: NO_STORE });
  }
  return call("DELETE");
}
