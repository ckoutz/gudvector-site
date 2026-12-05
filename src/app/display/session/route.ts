import { cookies } from "next/headers";
import { DISPLAY_COOKIE, fetchDisplay, pairDisplay } from "@/lib/household";

const KEY = /^[A-Za-z0-9_-]{43}$/;
const CODE = /^[A-Z0-9]{8}$/;

// Only this site's own pages may pair a screen. Safari sends Origin on form
// posts; without it, the Referer must be ours.
function sameOrigin(request: Request): boolean {
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  const source = request.headers.get("origin") ?? request.headers.get("referer");
  return !!host && !!source && URL.parse(source)?.host === host;
}

// A mistyped or revoked key stores nothing.
async function checkKey(key: string): Promise<"ok" | "unauthorized" | "unavailable"> {
  if (!key || key.length > 128) return "unauthorized";
  const today = new Date().toISOString().slice(0, 10);
  const tomorrow = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
  const check = await fetchDisplay(key, today, tomorrow);
  return check.ok ? "ok" : check.status === "unauthorized" ? "unauthorized" : "unavailable";
}

async function remember(key: string) {
  const store = await cookies();
  store.set(DISPLAY_COOKIE, key, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/display",
    maxAge: 400 * 24 * 60 * 60,
  });
}

// "" for a malformed escape, which no key contains.
function decoded(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return "";
  }
}

// The form takes a pairing code (8 letters/digits, dash and case optional), a
// full display link or a bare key.
async function pairFromForm(input: string): Promise<{ ok: true; key: string } | { ok: false; error: "bad" | "offline" }> {
  const raw = input.trim();
  const fromLink = /[#?&]key=([^&#\s]+)/.exec(raw)?.[1];
  let key = fromLink ? decoded(fromLink) : KEY.test(raw) ? raw : null;
  if (key === "") return { ok: false, error: "bad" };
  if (key === null) {
    const code = raw.replace(/[\s-]/g, "").toUpperCase();
    if (!CODE.test(code)) return { ok: false, error: "bad" };
    const paired = await pairDisplay(code);
    if (!paired.ok) return { ok: false, error: paired.status === "bad_code" ? "bad" : "offline" };
    key = paired.token;
  } else {
    const checked = await checkKey(key);
    if (checked !== "ok") return { ok: false, error: checked === "unauthorized" ? "bad" : "offline" };
  }
  await remember(key);
  return { ok: true, key };
}

// Turns a display link (#key=..., never sent to a server log) or a pairing
// code into an httpOnly cookie for this screen. JSON comes from the link page's
// script; a form post comes from the no-JS pairing form and gets a redirect,
// or, sent by the page's script (Accept: application/json), JSON with the key
// so the script can keep a copy. Neither the key nor the code ever goes in a URL.
export async function POST(request: Request) {
  const form = (request.headers.get("content-type") ?? "").startsWith("application/x-www-form-urlencoded");
  if (!sameOrigin(request)) {
    return form ? new Response(null, { status: 403 }) : Response.json({ ok: false }, { status: 403 });
  }
  if (form) {
    let input = "";
    try {
      const value = (await request.formData()).get("link");
      input = typeof value === "string" ? value : "";
    } catch {}
    const result = await pairFromForm(input.slice(0, 600));
    if ((request.headers.get("accept") ?? "").includes("application/json")) {
      return Response.json(result, { headers: { "Cache-Control": "no-store" } });
    }
    const to = result.ok ? "/display" : `/display?link=${result.error}`;
    return new Response(null, { status: 303, headers: { Location: to, "Cache-Control": "no-store" } });
  }
  let key = "";
  try {
    const body = (await request.json()) as { key?: unknown };
    key = typeof body.key === "string" ? body.key.trim() : "";
  } catch {}
  if (!key || key.length > 128) return Response.json({ ok: false }, { status: 400 });
  const checked = await checkKey(key);
  if (checked !== "ok") return Response.json({ ok: false }, { status: checked === "unauthorized" ? 401 : 503 });
  await remember(key);
  return Response.json({ ok: true });
}
