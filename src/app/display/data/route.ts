import { cookies } from "next/headers";
import type { NextRequest } from "next/server";
import { gvasEnv } from "@/lib/gvas";
import { DISPLAY_COOKIE, fetchDisplay, sampleDisplay, validRange, type DisplayData } from "@/lib/household";
import { demoNamed } from "@/lib/demo";
import { demoShut } from "../demo-ended";
import { SAMPLES_COOKIE, samplesState, withSamples } from "@/lib/samples";

const NO_STORE = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" };

export async function GET(request: NextRequest) {
  const start = request.nextUrl.searchParams.get("start");
  const end = request.nextUrl.searchParams.get("end");
  const today = request.nextUrl.searchParams.get("today") ?? start;
  if (await demoShut()) return Response.json({ error: "not linked" }, { status: 401, headers: NO_STORE });
  if (!validRange(start, end)) return Response.json({ error: "bad range" }, { status: 400, headers: NO_STORE });
  const store = await cookies();
  // "Load samples" adds made-up items to this screen's copy only.
  const over = (d: DisplayData) => (samplesState(store.get(SAMPLES_COOKIE)?.value) === "on" ? withSamples(d, start!, end!, today!) : d);
  if (gvasEnv.mock) return Response.json(demoNamed(over(sampleDisplay(start!, end!, today!))), { headers: NO_STORE });
  const key = store.get(DISPLAY_COOKIE)?.value;
  if (!key) return Response.json({ error: "not linked" }, { status: 401, headers: NO_STORE });
  const result = await fetchDisplay(key, start!, end!);
  if (result.ok) return Response.json(over(result.data), { headers: NO_STORE });
  if (result.status === "unauthorized") {
    // The cookie is left as is: deleting it here could erase a new pairing
    // made while this request for the old key was in flight.
    return Response.json({ error: "not linked" }, { status: 401, headers: NO_STORE });
  }
  return Response.json({ error: result.status }, { status: result.status === "bad_range" ? 400 : 503, headers: NO_STORE });
}
