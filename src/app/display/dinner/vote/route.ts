import { forward, NO_STORE, sameSite } from "../proxy";

// A dinner vote tapped on the screen. JSON { member_id, pick: 1..3 | 0 none | -1 pick for us }.
export async function POST(request: Request) {
  if (!sameSite(request)) return Response.json({ ok: false }, { status: 403, headers: NO_STORE });
  let body: { member_id?: unknown; pick?: unknown } = {};
  try {
    body = (await request.json()) as typeof body;
  } catch {}
  const { member_id, pick } = body;
  if (typeof member_id !== "string" || !/^[0-9a-f-]{36}$/i.test(member_id) || typeof pick !== "number" || !Number.isInteger(pick) || pick < -1 || pick > 3) {
    return Response.json({ ok: false }, { status: 400, headers: NO_STORE });
  }
  return forward("POST", "vote", { member_id, pick });
}
