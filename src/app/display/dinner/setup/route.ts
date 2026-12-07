import { forward, NO_STORE, sameSite } from "../proxy";

// The one-time dinner setup in Settings: food notes per person, weekday cooks, staples.
export async function GET() {
  return forward("GET", "setup");
}

export async function PUT(request: Request) {
  if (!sameSite(request)) return Response.json({ ok: false }, { status: 403, headers: NO_STORE });
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ ok: false }, { status: 400, headers: NO_STORE });
  }
  if (!body || typeof body !== "object" || !Array.isArray((body as { people?: unknown }).people)) {
    return Response.json({ ok: false }, { status: 400, headers: NO_STORE });
  }
  return forward("PUT", "setup", body);
}
