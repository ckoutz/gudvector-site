import { cookies } from "next/headers";
import { gvasEnv } from "@/lib/gvas";
import { DISPLAY_COOKIE, flightRouteCall, type FlightRoute } from "@/lib/household";

const NO_STORE = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" };

function mockRoute(): FlightRoute {
  const now = Date.now();
  return {
    status: "connected", note: null,
    origin: { code: "KTEB", name: "Teterboro", city: "Teterboro", latitude: 40.85, longitude: -74.06, timezone: "America/New_York" },
    destination: { code: "KPBI", name: "Palm Beach Intl", city: "West Palm Beach", latitude: 26.68, longitude: -80.1, timezone: "America/New_York" },
    departed_at: new Date(now - 70 * 60_000).toISOString(), flightaware_eta: new Date(now + 62 * 60_000).toISOString(),
    updated_at: new Date(now - 9 * 60_000).toISOString(), eta: new Date(now + 58 * 60_000).toISOString(),
    percent: 54, estimated: true, landed: false,
  };
}

// Route, airports and arrival for today's flight. GVAS asks FlightAware only
// on the first open (or when the plane strays from the stored route).
export async function GET() {
  if (gvasEnv.mock) return Response.json(mockRoute(), { headers: NO_STORE });
  const key = (await cookies()).get(DISPLAY_COOKIE)?.value;
  if (!key) return Response.json({ ok: false }, { status: 401, headers: NO_STORE });
  const result = await flightRouteCall(key);
  if (result.ok) return Response.json(result.data, { headers: NO_STORE });
  return Response.json({ ok: false }, { status: result.status, headers: NO_STORE });
}
