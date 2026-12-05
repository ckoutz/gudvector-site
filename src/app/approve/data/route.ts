import { cookies } from "next/headers";
import { gvasEnv } from "@/lib/gvas";
import { APPROVE_COOKIE, decideApproval, fetchApprovals, sameOrigin, sampleApprovals } from "@/lib/approve";

const NO_STORE = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" };

async function key(): Promise<string | null> {
  return (await cookies()).get(APPROVE_COOKIE)?.value ?? null;
}

export async function GET() {
  if (gvasEnv.mock) return Response.json(sampleApprovals(), { headers: NO_STORE });
  const phone = await key();
  if (!phone) return Response.json({ error: "not paired" }, { status: 401, headers: NO_STORE });
  const result = await fetchApprovals(phone);
  if (result === "unauthorized") return Response.json({ error: "not paired" }, { status: 401, headers: NO_STORE });
  if (result === "unavailable") return Response.json({ error: "unavailable" }, { status: 503, headers: NO_STORE });
  return Response.json(result, { headers: NO_STORE });
}

// {id, pick}: the number tapped, or null for Deny.
export async function POST(request: Request) {
  if (!sameOrigin(request)) return Response.json({ error: "forbidden" }, { status: 403, headers: NO_STORE });
  const body = (await request.json().catch(() => null)) as { id?: unknown; pick?: unknown } | null;
  const id = typeof body?.id === "string" && body.id.length <= 64 ? body.id : null;
  const pick = typeof body?.pick === "number" && Number.isInteger(body.pick) ? body.pick : null;
  if (!id) return Response.json({ error: "bad request" }, { status: 400, headers: NO_STORE });
  if (gvasEnv.mock) return Response.json({ outcome: pick === 47 ? "approved" : "denied" }, { headers: NO_STORE });
  const phone = await key();
  if (!phone) return Response.json({ error: "not paired" }, { status: 401, headers: NO_STORE });
  const outcome = await decideApproval(phone, id, pick);
  if (outcome === "unauthorized") return Response.json({ error: "not paired" }, { status: 401, headers: NO_STORE });
  if (outcome === "missing") return Response.json({ error: "gone" }, { status: 404, headers: NO_STORE });
  if (outcome === "unavailable") return Response.json({ error: "unavailable" }, { status: 503, headers: NO_STORE });
  return Response.json({ outcome }, { headers: NO_STORE });
}
