import { cookies } from "next/headers";
import { DEMO_COOKIE, demoOpen, demoUntil } from "@/lib/demo";

const HEADERS = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex", "Referrer-Policy": "no-referrer" };

// The demo link: opens the sample-data screen on this browser until the demo ends.
export async function GET(_request: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  if (!demoOpen(code) || !demoUntil) return new Response("This demo has ended.", { status: 404, headers: HEADERS });
  (await cookies()).set(DEMO_COOKIE, code, { httpOnly: true, secure: true, sameSite: "lax", path: "/", expires: demoUntil });
  return new Response(null, { status: 303, headers: { ...HEADERS, Location: "/display" } });
}
