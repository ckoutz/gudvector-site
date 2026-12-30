import { cookies } from "next/headers";
import { gvasEnv } from "@/lib/gvas";
import { DISPLAY_COOKIE, voiceCall, voiceSay } from "@/lib/household";

const NO_STORE = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" };
const MAX_CLIP = 2 * 1024 * 1024;

// Shared by the voice routes: same-origin only, the screen's cookie, then GVAS.
function sameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  return !!origin && !!host && URL.parse(origin)?.host === host;
}

export async function relay(request: Request, path: "" | "text" | "sample") {
  if (!sameOrigin(request)) return Response.json({ ok: false }, { status: 403, headers: NO_STORE });
  let body: BodyInit = "{}";
  let type = "application/json";
  if (path === "") {
    const clip = await request.arrayBuffer();
    if (!clip.byteLength || clip.byteLength > MAX_CLIP) return Response.json({ ok: false }, { status: 413, headers: NO_STORE });
    body = clip;
    type = (request.headers.get("content-type") ?? "audio/mp4").split(";")[0];
  } else if (path === "text") {
    let text: unknown;
    try {
      ({ text } = (await request.json()) as { text?: unknown });
    } catch {}
    if (typeof text !== "string" || !text.trim() || text.length > 300) return Response.json({ ok: false }, { status: 400, headers: NO_STORE });
    body = JSON.stringify({ text });
  }
  if (gvasEnv.mock) {
    const heard = path === "text" ? JSON.parse(String(body)).text : path === "" ? "Oma, pasta timer 9 minutes" : "";
    const reply = path === "sample" ? "Hi, I'm Oma. Did you eat today? Take a jacket, it's cold out." : heard === "YES" ? "Done. The pasta timer is running." : heard === "No" ? "Okay, I won't." : 'Start a "pasta" timer for 9 minutes? Reply YES.';
    return Response.json({ heard, reply, audio: "" }, { headers: NO_STORE });
  }
  const key = (await cookies()).get(DISPLAY_COOKIE)?.value;
  if (!key) return Response.json({ ok: false }, { status: 401, headers: NO_STORE });
  const result = await voiceCall(key, path, body, type);
  if (result.ok) return Response.json(result.data, { headers: NO_STORE });
  return Response.json({ ok: false }, { status: result.status, headers: NO_STORE });
}

// Oma's last answer spoken as it's made; passed straight through so it starts playing early.
export async function say(request: Request) {
  if (!sameOrigin(request)) return Response.json({ ok: false }, { status: 403, headers: NO_STORE });
  let whole: unknown = false;
  try {
    ({ whole } = (await request.json()) as { whole?: unknown });
  } catch {}
  if (gvasEnv.mock) return Response.json({ ok: false }, { status: 404, headers: NO_STORE });
  const key = (await cookies()).get(DISPLAY_COOKIE)?.value;
  if (!key) return Response.json({ ok: false }, { status: 401, headers: NO_STORE });
  const res = await voiceSay(key, whole === true);
  if (!res?.ok || !res.body) {
    const status = res && [401, 404, 429].includes(res.status) ? res.status : 503;
    return Response.json({ ok: false }, { status, headers: NO_STORE });
  }
  if (whole === true) return Response.json(await res.json(), { headers: NO_STORE });
  return new Response(res.body, {
    headers: { ...NO_STORE, "Content-Type": "audio/pcm", "X-Sample-Rate": res.headers.get("x-sample-rate") ?? "24000" },
  });
}
