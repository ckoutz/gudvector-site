"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { DISPLAY_KEY_STORE, markScriptRuns } from "./shared";

function keep(key: string) {
  try {
    localStorage.setItem(DISPLAY_KEY_STORE, key);
  } catch {}
}

export function forgetKey() {
  try {
    localStorage.removeItem(DISPLAY_KEY_STORE);
  } catch {}
}

// Set once a display link opened here is pairing, so the old stored key can't race it.
let pairingFromLink = false;

// Re-links from the stored key when the cookie is gone (or expired while the
// app stayed open), at most once a minute so a refused cookie can't cause a
// reload loop. Only GVAS refusing the key itself forgets it.
export function restore() {
  if (pairingFromLink) return;
  let key: string | null = null;
  try {
    key = localStorage.getItem(DISPLAY_KEY_STORE);
    const last = Number(sessionStorage.getItem("gv_display_restore") ?? 0);
    if (!key || Date.now() - last < 60_000) return;
    sessionStorage.setItem("gv_display_restore", String(Date.now()));
  } catch {
    return;
  }
  fetch("/display/session", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ key }) })
    .then((res) => {
      if (res.ok) window.location.reload();
      else if (res.status === 401) forgetKey();
    })
    .catch(() => {});
}

// The display sits on top of the site's header, footer and chat; this makes
// everything outside it inert so it can't be reached by keyboard or screen
// reader either.
export function useOwnScreen() {
  return useCallback((node: HTMLElement | null) => {
    if (!node) return;
    const hidden: Element[] = [];
    for (let el: HTMLElement | null = node; el && el !== document.body; el = el.parentElement) {
      for (const sib of Array.from(el.parentElement?.children ?? [])) {
        if (sib !== el && !sib.hasAttribute("inert") && !["SCRIPT", "STYLE", "LINK"].includes(sib.tagName)) {
          sib.setAttribute("inert", "");
          hidden.push(sib);
        }
      }
    }
    return () => hidden.forEach((el) => el.removeAttribute("inert"));
  }, []);
}

export type PairState = "none" | "linking" | "refused" | "offline";

// Reads a display link (#key=...) once, clears it from the address bar and
// pairs this screen with it, replacing any earlier pairing.
export function usePairFromLink(): PairState {
  const [state, setState] = useState<PairState>("none");
  useEffect(() => {
    markScriptRuns();
    const pair = () => {
      const key = new URLSearchParams(window.location.hash.slice(1)).get("key");
      if (!key) return;
      pairingFromLink = true;
      history.replaceState(null, "", window.location.pathname);
      setState("linking");
      fetch("/display/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key }),
      })
        .then((res) => {
          if (!res.ok) return setState(res.status === 401 ? "refused" : "offline");
          keep(key);
          window.location.reload();
        })
        .catch(() => setState("offline"));
    };
    pair();
    // A link opened in a tab already showing /display only changes the hash.
    window.addEventListener("hashchange", pair);
    return () => window.removeEventListener("hashchange", pair);
  }, []);
  return state;
}

export type LinkNotice = "bad" | "offline" | "refused" | null;

// Pairing works without client JS through the form; with JS a display link
// opened here (#key=...) still pairs on its own.
export function LinkScreen({ notice }: { notice: LinkNotice }) {
  const state = usePairFromLink();
  const own = useOwnScreen();
  useEffect(() => {
    if (notice === "refused") forgetKey();
    else if (!notice && !window.location.hash) restore();
  }, [notice]);
  // With JS the form posts by script, so the key comes back and is kept.
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const body = new URLSearchParams();
    body.set("link", String(new FormData(e.currentTarget).get("link") ?? ""));
    fetch("/display/session", { method: "POST", headers: { Accept: "application/json" }, body })
      .then((res) => (res.ok ? (res.json() as Promise<{ ok: boolean; key?: string; error?: string }>) : { ok: false, error: "offline" }))
      .then((r) => {
        if (r.ok && r.key) keep(r.key);
        window.location.replace(r.ok ? "/display" : `/display?link=${r.error === "bad" ? "bad" : "offline"}`);
      })
      .catch(() => window.location.replace("/display?link=offline"));
  };
  const text =
    state !== "none"
      ? {
          linking: "Linking this screen…",
          refused: "That link was turned off or mistyped. Make a new one in setup.",
          offline: "Couldn't reach the calendar. Check the Wi-Fi and open the link again.",
        }[state]
      : {
          bad: "That code didn't work. Codes last 30 minutes and work once.",
          offline: "Couldn't reach the calendar. Check the Wi-Fi and try again.",
          refused: "This screen's link was turned off. Enter a new pairing code or display link.",
          none: "This screen isn't linked yet. Enter the pairing code from setup, or open the display link once on this iPad.",
        }[notice ?? "none"];
  return (
    <div ref={own} className="fixed inset-0 z-[60] flex items-center justify-center bg-[#f7f3ea] p-8 text-[#24211c]">
      <meta name="theme-color" content="#f7f3ea" />
      <div className="w-full max-w-2xl text-center">
        <h1 className="font-serif text-4xl">Counter calendar</h1>
        <p className="mt-4 text-xl" role={notice || state !== "none" ? "status" : undefined}>
          {text}
        </p>
        <form method="post" action="/display/session" onSubmit={submit} className="mt-10 text-left">
          <label htmlFor="link" className="block text-lg font-medium">
            Pairing code or display link
          </label>
          <div className="mt-2 flex gap-3">
            <input
              id="link"
              name="link"
              type="text"
              required
              maxLength={600}
              autoComplete="off"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              className="min-w-0 flex-1 rounded-2xl border-2 border-[#d8d0bf] bg-white px-5 py-4 text-2xl outline-none focus:border-[#2f7f7a]"
            />
            <button type="submit" className="rounded-2xl bg-[#2f7f7a] px-8 py-4 text-2xl font-semibold text-white">
              Link
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
