"use client";

import { useCallback, useEffect, useState } from "react";
import type { Approvals, Outcome } from "@/lib/approve";

const SAID: Record<Outcome, string> = {
  approved: "Approved.",
  denied: "Denied. Nothing was shared.",
  expired: "That request ran out. Ask again.",
};

function bytes(base64url: string): Uint8Array<ArrayBuffer> {
  const raw = atob(base64url.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (base64url.length % 4)) % 4));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

function left(expires: string, now: number): string {
  const seconds = Math.max(0, Math.round((Date.parse(expires) - now) / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

export function Approver({ initial, sample }: { initial: Approvals | null; sample: boolean }) {
  const [data, setData] = useState<Approvals | null>(initial);
  const [said, setSaid] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [push, setPush] = useState<"unsupported" | "install" | "off" | "on" | "blocked">("off");

  const refresh = useCallback(async () => {
    const res = await fetch("/approve/data", { cache: "no-store" }).catch(() => null);
    if (res?.status === 401) return window.location.reload();
    if (res?.ok) setData((await res.json()) as Approvals);
  }, []);

  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), 1000);
    const poll = setInterval(() => document.visibilityState === "visible" && refresh(), 5000);
    const seen = () => document.visibilityState === "visible" && refresh();
    document.addEventListener("visibilitychange", seen);
    return () => {
      clearInterval(tick);
      clearInterval(poll);
      document.removeEventListener("visibilitychange", seen);
    };
  }, [refresh]);

  useEffect(() => {
    void (async () => {
      const standalone = window.matchMedia("(display-mode: standalone)").matches;
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
        // iPhone Safari offers push only once the app is on the Home Screen.
        return setPush(standalone ? "unsupported" : "install");
      }
      if (Notification.permission === "denied") return setPush("blocked");
      try {
        const registration = await navigator.serviceWorker.register("/approve-sw.js", {
          scope: "/approve",
          updateViaCache: "none",
        });
        const existing = await registration.pushManager.getSubscription();
        setPush(existing && data?.can_push ? "on" : "off");
      } catch {
        setPush("unsupported");
      }
    })();
  }, [data?.can_push]);

  async function turnOn() {
    if (!data?.push_key) return setSaid("Oma can't send notifications yet; she'll text you instead.");
    if ((await Notification.requestPermission()) !== "granted") return setPush("blocked");
    const registration = await navigator.serviceWorker.ready;
    const subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: bytes(data.push_key),
    });
    const res = await fetch("/approve/subscription", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(subscription.toJSON()),
    });
    setPush(res.ok ? "on" : "off");
    if (!res.ok) setSaid("Couldn't turn on notifications. Try again.");
  }

  async function answer(id: string, pick: number | null) {
    setBusy(true);
    const res = await fetch("/approve/data", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, pick }),
    }).catch(() => null);
    setBusy(false);
    if (res?.ok) {
      const { outcome } = (await res.json()) as { outcome: Outcome };
      setSaid(SAID[outcome] ?? null);
    } else setSaid(res?.status === 404 ? "That request is gone." : "Can't reach Oma right now. Try again.");
    setData((current) => current && { ...current, requests: current.requests.filter((r) => r.id !== id) });
    if (!sample) refresh();
  }

  const requests = (data?.requests ?? []).filter((r) => Date.parse(r.expires_at) > now);
  return (
    // Full screen over the site's header and chat, like the counter screen.
    <div className="fixed inset-0 z-[60] overflow-y-auto bg-[#f8f5ee]">
    <main className="mx-auto flex min-h-dvh max-w-md flex-col gap-6 bg-[#f8f5ee] px-6 py-10 text-stone-800">
      <header className="flex items-baseline justify-between">
        <h1 className="text-2xl font-semibold">Oma Approve</h1>
        {data && <span className="text-sm text-stone-500">{data.label}</span>}
      </header>
      {!data && <p className="text-red-700">Can&rsquo;t reach Oma right now; trying again.</p>}
      {said && (
        <p role="status" className="rounded-lg bg-white px-4 py-3 text-lg shadow-sm">
          {said}
        </p>
      )}
      {requests.length === 0 && data && <p className="text-stone-600">Nothing waiting. Oma will ask here when she needs your OK.</p>}
      {requests.map((request) => (
        <section key={request.id} className="flex flex-col gap-4 rounded-2xl bg-white p-5 shadow">
          <div>
            <p className="text-sm text-stone-500">
              Oma needs your OK · {request.source} · {left(request.expires_at, now)} left
            </p>
            <p className="mt-1 text-xl font-medium">{request.what}</p>
          </div>
          <p className="text-stone-700">Tap the number Oma showed you.</p>
          <div className="grid grid-cols-3 gap-3">
            {request.choices.map((n) => (
              <button
                key={n}
                disabled={busy}
                onClick={() => answer(request.id, n)}
                className="rounded-xl border-2 border-stone-800 py-5 text-3xl font-semibold tabular-nums active:bg-stone-100"
              >
                {n}
              </button>
            ))}
          </div>
          <button
            disabled={busy}
            onClick={() => answer(request.id, null)}
            className="rounded-xl bg-red-700 py-3 text-lg font-medium text-white"
          >
            Deny
          </button>
        </section>
      ))}
      <footer className="mt-auto text-sm text-stone-600">
        {push === "install" && <p>Add Oma Approve to your Home Screen to get notifications. Until then Oma texts you instead.</p>}
        {push === "off" && (
          <button onClick={turnOn} className="rounded-lg border border-stone-400 px-4 py-2">
            Turn on notifications
          </button>
        )}
        {push === "on" && <p>Notifications are on.</p>}
        {push === "blocked" && <p>Notifications are off in Settings; Oma texts you instead.</p>}
        {push === "unsupported" && <p>This phone can&rsquo;t get notifications; Oma texts you instead.</p>}
        <p className="mt-2">No phone handy? Reply to Oma&rsquo;s text with YES and the number.</p>
      </footer>
    </main>
    </div>
  );
}
