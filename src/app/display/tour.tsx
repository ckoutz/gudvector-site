"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { PhoneFrame, Thread, type Bubble } from "@/components/gus-phone";

// The demo's click-through tour: bubbles over the real (sample) screen, and
// an iPhone that plays a scripted Oma text thread. Nothing is sent or saved.

type Step = { target?: string; title: string; text: string; phone?: Bubble[]; phoneLabel?: string };

export const STEPS: Step[] = [
  {
    title: "Welcome to Oma",
    text: "This is the family calendar on the kitchen counter, with a made-up family: Alex, Riley and Biscuit the dog. Nothing here saves or reaches anyone.",
  },
  {
    target: "views",
    title: "Day, Week, Month and Pinboard",
    text: "Day by person gives everyone their own column. Week and Month show the whole family's plans.",
  },
  {
    target: "week",
    title: "Text Oma to add things",
    text: "Text her like you'd text a person. She asks first, then it's on the calendar.",
    phoneLabel: "Adding an event by text",
    phone: [
      { from: "me", text: "add soccer Sat 9am for Riley" },
      { from: "gus", text: "Add Soccer, Sat 9 AM, to Riley's calendar? Reply YES." },
      { from: "me", text: "YES" },
      { from: "gus", text: "Done. Soccer is on Riley's calendar for Sat 9 AM." },
    ],
  },
  {
    target: "chores",
    title: "Chores and to-dos",
    text: "Today's chores for each person. Tap the box when one is done.",
  },
  {
    target: "shopping",
    title: "Shopping list",
    text: "Anyone can text Oma what to buy, and it shows up here.",
    phoneLabel: "Adding to the shopping list by text",
    phone: [
      { from: "me", text: "add milk and eggs" },
      { from: "gus", text: "Added milk and eggs to Shopping." },
    ],
  },
  {
    target: "board",
    title: "Pinboard and stickers",
    text: "Text a photo and Oma pins it to the Pinboard. Send an invitation and she asks where it goes first.",
    phoneLabel: "Texting a photo of an invitation",
    phone: [
      { from: "me", text: "(Photo of a birthday invitation)" },
      { from: "gus", text: "Maya's party, Sat 2 to 4 PM. Pinboard and calendar, just calendar, or just Pinboard?" },
      { from: "me", text: "both" },
      { from: "gus", text: "Pinned it, and Maya's party is on the calendar." },
    ],
  },
  {
    target: "oma",
    title: "Oma's morning note",
    text: "Every morning Oma sums up the day on the screen, and texts it at 7 AM.",
    phoneLabel: "Oma's morning text",
    phone: [
      { time: "7:00 AM" },
      { from: "gus", text: "Good morning! Alex has lunch at noon and a work call at 12:30. Riley's run is at 5:30. Biscuit's Simparica is due today." },
    ],
  },
  {
    target: "settings",
    title: "Make it yours",
    text: "Settings has night mode, sounds and what Oma may do without asking. Tap the mic to talk to Oma. That's the tour!",
  },
];

// The pilot family's own screen: no made-up family, and no texted adds or
// photos, which the pilot's Telegram doesn't do yet.
const PILOT_TEXT: Record<string, string> = {
  "Welcome to Oma": "This is your family's calendar on the kitchen counter. Here's a quick look around; skip it any time.",
  "Shopping list": "Anyone can message Oma on Telegram what to buy, and it shows up here.",
  "Pinboard and stickers": "Your family's Pinboard, for pictures and stickers.",
  "Oma's morning note": "Every morning Oma sums up the day on the screen, and sends it on Telegram at 7 AM.",
};
export const PILOT_STEPS: Step[] = STEPS.filter((s) => s.title !== "Text Oma to add things").map(({ target, title, text }) => ({ target, title, text: PILOT_TEXT[title] ?? text }));

const DONE_KEY = "oma-tour-done";
const PAD = 8;

type Box = { top: number; left: number; width: number; height: number };

function boxOf(target: string | undefined): Box | null {
  if (!target) return null;
  const el = document.querySelector(`[data-tour="${target}"]`);
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return r.width && r.height ? { top: r.top - PAD, left: r.left - PAD, width: r.width + PAD * 2, height: r.height + PAD * 2 } : null;
}

function Phone({ thread, label, small }: { thread: Bubble[]; label: string; small: boolean }) {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    if (shown >= thread.length) return;
    const t = setTimeout(() => setShown((n) => n + 1), shown === 0 ? 300 : 1100);
    return () => clearTimeout(t);
  }, [shown, thread.length]);
  return (
    <div className={small ? "w-[150px]" : "w-[230px]"}>
      <PhoneFrame label={label}>
        <div className="flex flex-col items-center border-b border-line bg-peach-2 pb-2 pt-1">
          <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-orange text-[15px] font-semibold text-white">O</span>
          <span className="mt-1 text-[11px] font-medium text-ink">Oma ›</span>
        </div>
        <Thread items={thread.slice(0, shown)} />
        <div className="flex items-center gap-1.5 border-t border-line px-2.5 py-2">
          <span className="flex-1 rounded-full border border-line px-3 py-1 text-[10.5px] text-muted">Text Message</span>
        </div>
      </PhoneFrame>
      <p className="sr-only">
        {thread.map((b) => ("time" in b ? b.time : `${b.from === "me" ? "You" : "Oma"}: ${b.text}`)).join(". ")}
      </p>
      {shown >= thread.length && (
        <button type="button" onClick={() => setShown(0)} className="mx-auto mt-2 block text-[14px] font-semibold text-white underline">
          Play again
        </button>
      )}
    </div>
  );
}

function seenTour(): boolean {
  try {
    return localStorage.getItem(DONE_KEY) === "1";
  } catch {
    return false;
  }
}

const noSubscribe = () => () => {};

export function Tour({ steps = STEPS }: { steps?: Step[] }) {
  // It opens by itself until this browser finishes or skips it once.
  const seen = useSyncExternalStore(noSubscribe, seenTour, () => true);
  const [picked, setStep] = useState<number | null | undefined>(undefined);
  const step = picked === undefined ? (seen ? null : 0) : picked;
  const [box, setBox] = useState<Box | null>(null);
  const [vp, setVp] = useState({ w: 1024, h: 768 });
  const current = step === null ? null : steps[step];
  const dialog = useRef<HTMLDivElement>(null);

  // Keyboard focus stays inside the tour while it's open.
  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    el.querySelector<HTMLElement>("[data-tour-next]")?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Tab") return;
      const all = Array.from(el.querySelectorAll<HTMLElement>("button"));
      if (!all.length) return;
      const at = all.indexOf(document.activeElement as HTMLElement);
      const next = at === -1 ? 0 : (at + (e.shiftKey ? -1 : 1) + all.length) % all.length;
      e.preventDefault();
      all[next].focus();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [step]);

  const measure = useCallback(() => {
    setBox(boxOf(current?.target));
    setVp({ w: window.innerWidth, h: window.innerHeight });
  }, [current]);
  useEffect(() => {
    if (!current) return;
    document.querySelector(`[data-tour="${current.target}"]`)?.scrollIntoView({ block: "nearest" });
    const frame = requestAnimationFrame(measure);
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
    };
  }, [current, measure]);

  const close = () => {
    try {
      localStorage.setItem(DONE_KEY, "1");
    } catch {}
    setStep(null);
  };

  if (step === null || !current) {
    return (
      <button
        type="button"
        onClick={() => setStep(0)}
        className="fixed bottom-5 left-1/2 z-[80] -translate-x-1/2 rounded-full bg-[#2f6b3a] px-5 py-2.5 text-[16px] font-semibold text-white shadow-lg"
      >
        Take the tour
      </button>
    );
  }

  const last = step === steps.length - 1;
  const { w: vw, h: vh } = vp;
  const cardW = Math.min(360, vw - 32);
  // The card sits below the highlighted part when there's room, otherwise above;
  // centred without one, or when the part fills the screen.
  const below = box ? box.top + box.height + 12 + 220 < vh : true;
  const above = box ? box.top - 12 - 220 > 0 : false;
  const cardStyle: React.CSSProperties = box && (below || above)
    ? {
        width: cardW,
        left: Math.max(16, Math.min(box.left, vw - cardW - 16)),
        ...(below ? { top: box.top + box.height + 12 } : { bottom: Math.max(16, vh - box.top + 12) }),
      }
    : { width: cardW, left: (vw - cardW) / 2, top: Math.max(16, vh / 2 - 120) };
  // The phone goes on the side of the screen away from the highlight.
  const phoneLeft = box ? box.left + box.width / 2 > vw / 2 : false;

  return (
    <div ref={dialog} role="dialog" aria-modal="true" aria-label={`Tour, step ${step + 1} of ${steps.length}: ${current.title}`} className="fixed inset-0 z-[90]">
      {box ? (
        <div
          aria-hidden
          className="pointer-events-none fixed rounded-2xl transition-all duration-300"
          style={{ ...box, boxShadow: "0 0 0 4px #f2c14e, 0 0 0 9999px rgba(10, 12, 14, 0.55)" }}
        />
      ) : (
        <div aria-hidden className="fixed inset-0 bg-[rgba(10,12,14,0.55)]" />
      )}
      {/* The card stays above the phone, so Next can always be tapped. */}
      <div className="fixed z-[2] rounded-2xl bg-[#fffdf8] p-5 text-[#2b2a26] shadow-2xl" style={cardStyle}>
        <p className="text-[13px] font-semibold uppercase tracking-wide text-[#2f6b3a]">
          {step + 1} of {steps.length}
        </p>
        <h2 className="mt-1 text-[21px] font-bold leading-tight">{current.title}</h2>
        <p className="mt-2 text-[16px] leading-snug">{current.text}</p>
        <div className="mt-4 flex items-center gap-2">
          <button type="button" onClick={close} className="min-h-11 rounded-xl px-3 text-[16px] font-medium text-[#6b665c]">
            Skip
          </button>
          <span className="flex-1" />
          {last ? (
            <>
              <button type="button" onClick={() => setStep(0)} className="min-h-11 rounded-xl border border-[#d8d2c4] px-4 text-[16px] font-semibold">
                Start over
              </button>
              <button type="button" data-tour-next onClick={close} className="min-h-11 rounded-xl bg-[#2f6b3a] px-5 text-[16px] font-semibold text-white">
                Done
              </button>
            </>
          ) : (
            <button type="button" data-tour-next onClick={() => setStep(step + 1)} className="min-h-11 rounded-xl bg-[#2f6b3a] px-5 text-[16px] font-semibold text-white">
              Next
            </button>
          )}
        </div>
      </div>
      {current.phone && (
        <div className={`fixed z-[1] ${vh > vw ? "bottom-6" : "top-1/2 -translate-y-1/2"} ${phoneLeft ? "left-6" : "right-6"}`}>
          <Phone key={step} thread={current.phone} label={current.phoneLabel ?? current.title} small={vw < 700} />
        </div>
      )}
    </div>
  );
}
