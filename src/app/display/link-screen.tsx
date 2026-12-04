"use client";

import { useEffect, useState } from "react";

export type PairState = "none" | "linking" | "refused" | "offline";

// Reads a display link (#key=...) once, clears it from the address bar and
// pairs this screen with it, replacing any earlier pairing.
export function usePairFromLink(): PairState {
  const [state, setState] = useState<PairState>("none");
  useEffect(() => {
    const key = new URLSearchParams(window.location.hash.slice(1)).get("key");
    if (!key) return;
    history.replaceState(null, "", window.location.pathname);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setState("linking");
    fetch("/display/session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ key }),
    })
      .then((res) => (res.ok ? window.location.reload() : setState(res.status === 401 ? "refused" : "offline")))
      .catch(() => setState("offline"));
  }, []);
  return state;
}

export function LinkScreen() {
  const state = usePairFromLink();
  const text = {
    none: "This screen isn't linked yet. Open the display link from setup once on this iPad.",
    linking: "Linking this screen…",
    refused: "That link was turned off or mistyped. Make a new one in setup.",
    offline: "Couldn't reach the calendar. Check the Wi-Fi and open the link again.",
  }[state];
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-[#f7f3ea] p-8 text-[#24211c]">
      <div className="max-w-xl text-center">
        <h1 className="font-serif text-4xl">Counter calendar</h1>
        <p className="mt-4 text-xl">{text}</p>
      </div>
    </div>
  );
}
