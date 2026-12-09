import { cookies } from "next/headers";
import { gvasEnv } from "@/lib/gvas";
import { cardAction, type CardAction, DISPLAY_COOKIE, fetchPicture } from "@/lib/household";
import { invitationSvg, SAMPLE_INVITATION } from "@/lib/samples";

const NO_STORE = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" };
const ACTIONS: CardAction[] = ["pin", "unpin", "delete", "undelete", "shelve", "board"];

const SAMPLE_COLORS: Record<string, string> = { photo: "#7aa6c2", invite: "#e9b44c", mail: "#efe9dc", doc: "#d8e2dc" };

function sampleSvg(id: string, big: boolean) {
  if (id === SAMPLE_INVITATION) return svgResponse(invitationSvg(big));
  const kind = /^sample-(photo|invite|mail|doc)-\d$/.exec(id)?.[1];
  if (!kind) return new Response(null, { status: 404, headers: NO_STORE });
  const tall = id === "sample-invite-1" || id === "sample-invite-2" || id === "sample-photo-2" || id === "sample-doc-1";
  const [w, h] = tall ? [900, 1200] : [1200, 900];
  const color = SAMPLE_COLORS[kind] ?? "#ccc";
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${big ? w : w / 2.5}" height="${big ? h : h / 2.5}" viewBox="0 0 ${w} ${h}"><rect width="100%" height="100%" fill="${color}"/><circle cx="${w * 0.7}" cy="${h * 0.3}" r="${w * 0.12}" fill="#fff8"/><path d="M0 ${h * 0.8} L${w * 0.35} ${h * 0.45} L${w * 0.6} ${h * 0.7} L${w * 0.8} ${h * 0.55} L${w} ${h * 0.8} V${h} H0Z" fill="#0003"/><text x="50%" y="92%" font-family="sans-serif" font-size="${w / 18}" text-anchor="middle" fill="#0007">Sample ${kind}${id === "sample-invite-2" ? " (back)" : ""}</text></svg>`;
  return svgResponse(svg);
}

function svgResponse(svg: string) {
  return new Response(svg, {
    headers: { "Content-Type": "image/svg+xml", "Cache-Control": "private, max-age=3600", "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'" },
  });
}

// The cleaned picture of a card, only for the paired screen (never a public link).
export async function GET(_request: Request, { params }: { params: Promise<{ id: string; part: string }> }) {
  const { id, part } = await params;
  if (!id || id.length > 128 || (part !== "small" && part !== "large")) return new Response(null, { status: 404, headers: NO_STORE });
  if (gvasEnv.mock || id === SAMPLE_INVITATION) return sampleSvg(id, part === "large");
  const key = (await cookies()).get(DISPLAY_COOKIE)?.value;
  if (!key) return new Response(null, { status: 401, headers: NO_STORE });
  const res = await fetchPicture(key, id, part);
  if (!res) return new Response(null, { status: 404, headers: NO_STORE });
  return new Response(res.body, {
    headers: { "Content-Type": "image/jpeg", "Cache-Control": "private, max-age=600", "X-Robots-Tag": "noindex" },
  });
}

// Pin, unpin, move to the shelf or back on the board, take down or bring back a card. JSON for scripts; a plain form
// post (no scripts) is redirected back to the board.
export async function POST(request: Request, { params }: { params: Promise<{ id: string; part: string }> }) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (!origin || !host || URL.parse(origin)?.host !== host) {
    return Response.json({ ok: false }, { status: 403, headers: NO_STORE });
  }
  const { id, part } = await params;
  const action = ACTIONS.find((a) => a === part);
  const form = (request.headers.get("content-type") ?? "").includes("form");
  const back = (note?: string) =>
    new Response(null, { status: 303, headers: { ...NO_STORE, Location: `/display?view=board${note ? `&note=${note}` : ""}` } });
  if (!id || id.length > 128 || !action) return form ? back("card_failed") : Response.json({ ok: false }, { status: 400, headers: NO_STORE });
  if (gvasEnv.mock) {
    return form ? back() : Response.json({ id, pinned: action === "pin", on_shelf: action === "shelve" }, { headers: NO_STORE });
  }
  const key = (await cookies()).get(DISPLAY_COOKIE)?.value;
  if (!key) return form ? back("card_failed") : Response.json({ ok: false }, { status: 401, headers: NO_STORE });
  const result = await cardAction(key, id, action);
  if (form) return back(result.ok ? undefined : result.status === 422 ? "pins_full" : "card_failed");
  if (result.ok) return Response.json(result.data, { headers: NO_STORE });
  return Response.json({ ok: false, error: result.error }, { status: result.status, headers: NO_STORE });
}
