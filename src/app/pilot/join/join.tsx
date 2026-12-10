"use client";

import { useEffect, useRef, useState } from "react";

// The signup link carries its one-time code after the #, so it never reaches a server log.
export function Join() {
  const [failed, setFailed] = useState("");
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void (async () => {
      let code = "";
      try {
        code = decodeURIComponent(window.location.hash.slice(1));
      } catch {
        code = "";
      }
      window.history.replaceState(null, "", window.location.pathname);
      if (!code) {
        setFailed("This link is missing its code. Open the whole link Cameron sent you.");
        return;
      }
      try {
        const res = await fetch("/pilot/api/join", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code }) });
        if (res.ok) {
          window.location.replace("/pilot/setup");
          return;
        }
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        setFailed(body.error ?? "That signup link didn't work.");
      } catch {
        setFailed("Oma isn't reachable right now; try the link again.");
      }
    })();
  }, []);

  return (
    <div className="mx-auto max-w-xl px-6 py-20 text-center">
      <h1 className="font-display text-3xl font-semibold text-ink">{failed ? "That didn't work" : "Opening your setup…"}</h1>
      {failed && (
        <p role="alert" className="mt-4 text-[17px] text-char">
          {failed} If it was already used or is over a week old, ask Cameron for a new one.
        </p>
      )}
    </div>
  );
}
