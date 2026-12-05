import { cookies } from "next/headers";
import { gvasEnv } from "@/lib/gvas";
import { APPROVE_COOKIE, saveSubscription, sameOrigin, type PushSubscriptionIn } from "@/lib/approve";

const NO_STORE = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" };

// The phone's PushSubscription.toJSON(), or null to stop pushes.
export async function POST(request: Request) {
  if (!sameOrigin(request)) return Response.json({ error: "forbidden" }, { status: 403, headers: NO_STORE });
  const body = (await request.json().catch(() => null)) as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } } | null;
  let subscription: PushSubscriptionIn = null;
  if (body && typeof body.endpoint === "string") {
    const { p256dh, auth } = body.keys ?? {};
    if (typeof p256dh !== "string" || typeof auth !== "string" || body.endpoint.length > 1000) {
      return Response.json({ error: "bad subscription" }, { status: 400, headers: NO_STORE });
    }
    subscription = { endpoint: body.endpoint, keys: { p256dh, auth } };
  }
  if (gvasEnv.mock) return new Response(null, { status: 204, headers: NO_STORE });
  const phone = (await cookies()).get(APPROVE_COOKIE)?.value;
  if (!phone) return Response.json({ error: "not paired" }, { status: 401, headers: NO_STORE });
  const saved = await saveSubscription(phone, subscription);
  if (saved === "ok") return new Response(null, { status: 204, headers: NO_STORE });
  const status = saved === "unauthorized" ? 401 : saved === "refused" ? 422 : 503;
  return Response.json({ error: saved }, { status, headers: NO_STORE });
}
