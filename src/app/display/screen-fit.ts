"use client";

import { useEffect } from "react";

const KEY = "oma-screen-fit";

// iPadOS can wake the Home Screen app after a turn (asleep or in the background)
// still sized for the old way round: the page lays out portrait-wide on a
// landscape screen, the rest black and the bottom cut off. Then the page is
// taller (or wider) than the screen can be that way round, so it reloads, at
// most once a minute, and not while something typed is unsaved (it tries again on
// the next turn or wake). Split View and the keyboard only ever make it smaller.
export function useScreenFit() {
  useEffect(() => {
    const standalone = matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
    if (!standalone) return;
    let timer: number | undefined;
    const landscape = () => {
      const t = screen.orientation?.type;
      if (t) return t.startsWith("landscape");
      const o = (window as { orientation?: number }).orientation;
      return typeof o === "number" ? Math.abs(o) === 90 : null;
    };
    const stale = () => {
      const short = Math.min(screen.width, screen.height);
      const l = landscape();
      if (l === null || !short) return false;
      return (l ? window.innerHeight : window.innerWidth) > short + 20;
    };
    const typing = () =>
      [...document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>("input, textarea")].some(
        (el) => !["hidden", "checkbox", "radio", "button", "submit", "range", "color"].includes(el.type) && el.value.trim() !== "" && el.value !== el.defaultValue,
      );
    const check = () => {
      window.clearTimeout(timer);
      // After the turn has settled.
      timer = window.setTimeout(() => {
        if (document.visibilityState !== "visible" || !stale() || typing()) return;
        const last = Number(sessionStorage.getItem(KEY) ?? 0);
        if (Date.now() - last < 60_000) return;
        sessionStorage.setItem(KEY, String(Date.now()));
        location.reload();
      }, 1500);
    };
    check();
    const events = ["resize", "orientationchange", "pageshow", "focus"] as const;
    for (const e of events) window.addEventListener(e, check);
    document.addEventListener("visibilitychange", check);
    screen.orientation?.addEventListener?.("change", check);
    return () => {
      window.clearTimeout(timer);
      for (const e of events) window.removeEventListener(e, check);
      document.removeEventListener("visibilitychange", check);
      screen.orientation?.removeEventListener?.("change", check);
    };
  }, []);
}
