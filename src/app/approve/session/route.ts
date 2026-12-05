import { cookies } from "next/headers";
import { APPROVE_COOKIE, pairApprove, sameOrigin } from "@/lib/approve";

const CODE = /^[A-Z0-9]{8}$/;

// Pairs this phone from the code Oma texted (works without client JS).
export async function POST(request: Request) {
  const back = (note: string) => Response.redirect(new URL(`/approve${note ? `?note=${note}` : ""}`, request.url), 303);
  if (!sameOrigin(request)) return back("bad_code");
  const form = await request.formData().catch(() => null);
  const code = String(form?.get("code") ?? "").replace(/[\s-]/g, "").toUpperCase();
  if (!CODE.test(code)) return back("bad_code");
  const paired = await pairApprove(code);
  if (!paired.ok) return back(paired.status);
  const store = await cookies();
  store.set(APPROVE_COOKIE, paired.token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/approve",
    maxAge: 400 * 24 * 60 * 60,
  });
  return back("");
}
