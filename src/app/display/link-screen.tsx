"use client";

import { useCallback, useEffect, useState } from "react";
import { markScriptRuns } from "./shared";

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
      history.replaceState(null, "", window.location.pathname);
      setState("linking");
      fetch("/display/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key }),
      })
        .then((res) => (res.ok ? window.location.reload() : setState(res.status === 401 ? "refused" : "offline")))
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
      <div className="w-full max-w-2xl text-center">
        <h1 className="font-serif text-4xl">Counter calendar</h1>
        <p className="mt-4 text-xl" role={notice || state !== "none" ? "status" : undefined}>
          {text}
        </p>
        <form method="post" action="/display/session" className="mt-10 text-left">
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
