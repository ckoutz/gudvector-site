// Oma Approve client: a member's own phone approving their private requests.
// Server-side only: the phone's key lives in an httpOnly cookie and goes to
// GVAS as a Bearer token.

import { gvasEnv } from "@/lib/gvas";

export const APPROVE_COOKIE = "gv_approve";

export type ApprovalRequest = {
  id: string;
  what: string;
  source: string;
  choices: number[];
  expires_at: string;
};

export type Approvals = {
  label: string;
  can_push: boolean;
  // VAPID public key; null until the backend can push.
  push_key: string | null;
  requests: ApprovalRequest[];
};

export type Outcome = "approved" | "denied" | "expired";

type Failure = "unauthorized" | "unavailable";

async function call(path: string, key: string | null, init: RequestInit = {}): Promise<Response | Failure> {
  if (!gvasEnv.apiUrl) return "unavailable";
  try {
    const res = await fetch(`${gvasEnv.apiUrl}/v1/household/approve${path}`, {
      ...init,
      headers: {
        "Content-Type": "application/json",
        ...(key ? { Authorization: `Bearer ${key}` } : {}),
      },
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    if (res.status === 401) return "unauthorized";
    return res;
  } catch {
    return "unavailable";
  }
}

export async function pairApprove(code: string): Promise<{ ok: true; token: string } | { ok: false; status: "bad_code" | "unavailable" }> {
  const res = await call("/pair", null, { method: "POST", body: JSON.stringify({ code }) });
  if (res === "unavailable" || res === "unauthorized") return { ok: false, status: "unavailable" };
  if (res.status === 404) return { ok: false, status: "bad_code" };
  if (!res.ok) return { ok: false, status: "unavailable" };
  const body = (await res.json()) as { token?: unknown };
  const token = typeof body.token === "string" ? body.token : "";
  return token && token.length <= 128 ? { ok: true, token } : { ok: false, status: "unavailable" };
}

export async function fetchApprovals(key: string): Promise<Approvals | Failure> {
  const res = await call("", key);
  if (typeof res === "string") return res;
  return res.ok ? ((await res.json()) as Approvals) : "unavailable";
}

export async function decideApproval(key: string, id: string, pick: number | null): Promise<Outcome | "missing" | Failure> {
  const res = await call(`/${encodeURIComponent(id)}`, key, { method: "POST", body: JSON.stringify({ pick }) });
  if (typeof res === "string") return res;
  if (res.status === 404 || res.status === 422) return "missing";
  if (!res.ok) return "unavailable";
  const body = (await res.json()) as { outcome?: unknown };
  return body.outcome === "approved" || body.outcome === "denied" || body.outcome === "expired" ? body.outcome : "unavailable";
}

export type PushSubscriptionIn = { endpoint: string; keys: { p256dh: string; auth: string } } | null;

export async function saveSubscription(key: string, subscription: PushSubscriptionIn): Promise<"ok" | "refused" | Failure> {
  const res = await call("/subscription", key, {
    method: "POST",
    body: JSON.stringify(subscription ?? { endpoint: null, keys: null }),
  });
  if (typeof res === "string") return res;
  return res.ok ? "ok" : res.status === 422 ? "refused" : "unavailable";
}

export function sampleApprovals(): Approvals {
  const in4 = new Date(Date.now() + 4 * 60_000).toISOString();
  return {
    label: "Cam's iPhone",
    can_push: true,
    push_key: null,
    requests: [{ id: "sample-1", what: "Read Cam's bills in Gmail", source: "text", choices: [12, 47, 83], expires_at: in4 }],
  };
}

// Only this site's own pages may post here. Safari sends Origin on form posts;
// without it, the Referer must be ours.
export function sameOrigin(request: Request): boolean {
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  const source = request.headers.get("origin") ?? request.headers.get("referer");
  return !!host && !!source && URL.parse(source)?.host === host;
}
