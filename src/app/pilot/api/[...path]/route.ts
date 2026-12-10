import { cookies } from "next/headers";
import { isPilot, PILOT_COOKIE, pilotApi, setupPath, validKey } from "@/lib/pilot";

const HEADERS = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex", "Referrer-Policy": "no-referrer" };
const MAX_BODY = 4000;

// Only this site's own setup page may change anything.
function sameOrigin(request: Request): boolean {
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  const source = request.headers.get("origin") ?? request.headers.get("referer");
  return !!host && !!source && URL.parse(source)?.host === host;
}

function detail(body: unknown, fallback: string): string {
  const d = (body as { detail?: unknown } | null)?.detail;
  return typeof d === "string" ? d : fallback;
}

type Context = { params: Promise<{ path: string[] }> };

async function forward(request: Request, { params }: Context, method: string): Promise<Response> {
  if (!isPilot) return new Response("Not found", { status: 404, headers: HEADERS });
  const path = (await params).path.join("/");
  if (method !== "GET" && !sameOrigin(request)) return Response.json({ error: "Not allowed." }, { status: 403, headers: HEADERS });
  const body = method === "POST" || method === "PUT" ? (await request.text()).slice(0, MAX_BODY) : undefined;
  const store = await cookies();
  if (path === "join" && method === "POST") {
    let code = "";
    try {
      const given = (JSON.parse(body ?? "") as { code?: unknown }).code;
      code = typeof given === "string" ? given.slice(0, 64) : "";
    } catch {
      code = "";
    }
    if (!code) return Response.json({ error: "This link is missing its code." }, { status: 400, headers: HEADERS });
    const reply = await pilotApi("join", "POST", undefined, JSON.stringify({ code }));
    const key = (reply.body as { key?: unknown } | null)?.key;
    if (reply.status === 200 && typeof key === "string" && validKey(key)) {
      store.set(PILOT_COOKIE, key, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        // Lax, so the setup page opened from a Telegram or email link still finds it;
        // changes need a same-origin request anyway.
        sameSite: "lax",
        path: "/pilot",
        maxAge: 400 * 24 * 60 * 60,
      });
      return Response.json({ ok: true }, { headers: HEADERS });
    }
    return Response.json({ error: detail(reply.body, "That signup link didn't work.") }, { status: reply.status === 200 ? 503 : reply.status, headers: HEADERS });
  }
  if (!setupPath(path)) return new Response("Not found", { status: 404, headers: HEADERS });
  const key = store.get(PILOT_COOKIE)?.value;
  if (!validKey(key)) return Response.json({ error: "Open your signup link again." }, { status: 401, headers: HEADERS });
  const reply = await pilotApi(path, method, key, body);
  if (reply.status === 204) return new Response(null, { status: 204, headers: HEADERS });
  if (reply.status >= 400) return Response.json({ error: detail(reply.body, "That didn't work; try again.") }, { status: reply.status, headers: HEADERS });
  return Response.json(reply.body, { status: reply.status, headers: HEADERS });
}

export const GET = (request: Request, context: Context) => forward(request, context, "GET");
export const POST = (request: Request, context: Context) => forward(request, context, "POST");
export const PUT = (request: Request, context: Context) => forward(request, context, "PUT");
export const DELETE = (request: Request, context: Context) => forward(request, context, "DELETE");
