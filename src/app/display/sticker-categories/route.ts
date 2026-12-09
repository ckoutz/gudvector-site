import { cookies } from "next/headers";
import { gvasEnv } from "@/lib/gvas";
import { changeStickerCategories, DISPLAY_COOKIE } from "@/lib/household";

const NO_STORE = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" };
const ACTIONS = ["add", "rename", "drop"] as const;
const name = (raw: unknown) => (typeof raw === "string" ? raw.trim().slice(0, 30) : "");

// Add, rename or drop one of Ours' category tabs; answers with the tabs as they are now.
export async function PUT(request: Request) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (!origin || !host || URL.parse(origin)?.host !== host) {
    return Response.json({ ok: false }, { status: 403, headers: NO_STORE });
  }
  const body = (await request.json().catch(() => null)) as { action?: unknown; category?: unknown; new_name?: unknown } | null;
  const action = ACTIONS.find((a) => a === body?.action);
  const category = name(body?.category);
  const newName = name(body?.new_name);
  if (!action || !category || (action === "rename" && !newName)) return Response.json({ ok: false }, { status: 400, headers: NO_STORE });
  if (gvasEnv.mock) return Response.json({ ok: true, categories: null }, { headers: NO_STORE });
  const key = (await cookies()).get(DISPLAY_COOKIE)?.value;
  if (!key) return Response.json({ ok: false }, { status: 401, headers: NO_STORE });
  const categories = await changeStickerCategories(key, { action, category, new_name: newName });
  return Response.json({ ok: !!categories, categories }, { status: categories ? 200 : 400, headers: NO_STORE });
}
