"use client";

import { useCallback, useEffect, useState } from "react";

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

export function LinkScreen() {
  const state = usePairFromLink();
  const own = useOwnScreen();
  const text = {
    none: "This screen isn't linked yet. Open the display link from setup once on this iPad.",
    linking: "Linking this screen…",
    refused: "That link was turned off or mistyped. Make a new one in setup.",
    offline: "Couldn't reach the calendar. Check the Wi-Fi and open the link again.",
  }[state];
  return (
    <div ref={own} className="fixed inset-0 z-[60] flex items-center justify-center bg-[#f7f3ea] p-8 text-[#24211c]">
      <div className="max-w-xl text-center">
        <h1 className="font-serif text-4xl">Counter calendar</h1>
        <p className="mt-4 text-xl">{text}</p>
      </div>
    </div>
  );
}
