import { cookies } from "next/headers";
import { gvasEnv } from "@/lib/gvas";
import { addTodo, DISPLAY_COOKIE } from "@/lib/household";

const NO_STORE = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" };

// Adds a one-time to-do to a person's sticky for the paired screen. JSON
// { member_id, text } from the page's script, or the same fields from the
// plain form (no scripts), which then goes back to the cork board.
export async function POST(request: Request) {
  // Only this site's own display page may add to-dos.
  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (!origin || !host || URL.parse(origin)?.host !== host) {
    return Response.json({ ok: false }, { status: 403, headers: NO_STORE });
  }
  const form = !(request.headers.get("content-type") ?? "").includes("application/json");
  let memberId: unknown;
  let text: unknown;
  let due: unknown;
  try {
    if (form) {
      const body = await request.formData();
      memberId = body.get("member_id");
      text = body.get("text");
    } else {
      ({ member_id: memberId, text, due_on: due } = (await request.json()) as { member_id?: unknown; text?: unknown; due_on?: unknown });
    }
  } catch {}
  const back = (note: string | null) =>
    new Response(null, { status: 303, headers: { ...NO_STORE, Location: `/display?view=board${note ? `&note=${note}` : ""}` } });
  const clean = typeof text === "string" ? text.split(/\s+/).join(" ").trim() : "";
  const dueOn = typeof due === "string" && /^\d{4}-\d{2}-\d{2}$/.test(due) ? due : null;
  if (typeof memberId !== "string" || memberId.length > 64 || !clean || clean.length > 120 || (due != null && due !== "" && !dueOn)) {
    return form ? back("add_failed") : Response.json({ ok: false }, { status: 400, headers: NO_STORE });
  }
  if (gvasEnv.mock) {
    const data = { id: `added-${Date.now()}`, member_id: memberId, text: clean, done_at: null, added_here: true, due_on: dueOn };
    return form ? back(null) : Response.json(data, { status: 201, headers: NO_STORE });
  }
  const key = (await cookies()).get(DISPLAY_COOKIE)?.value;
  if (!key) return form ? back(null) : Response.json({ ok: false }, { status: 401, headers: NO_STORE });
  const result = await addTodo(key, memberId, clean, dueOn);
  if (form) return back(result.ok ? null : "add_failed");
  if (result.ok) return Response.json(result.data, { status: 201, headers: NO_STORE });
  const status = { unauthorized: 401, invalid: 400, busy: 429, unavailable: 503 }[result.status];
  return Response.json({ ok: false }, { status, headers: NO_STORE });
}
