"use client";

import { CloseX } from "./close-x";
import { useEffect, useRef, useState } from "react";
import type { DisplayTimer, TimerPerson } from "@/lib/household";
import type { Theme } from "./counter";

const MINUTES = [1, 3, 5, 10, 15, 20, 30, 45, 60];
// The server drops a finished timer after 30 minutes; the screen stops ringing then too.
const QUICK_MS = 3_000;
const RING_MS = 30 * 60_000;

// Safari only lets a page make sound after a touch, so the first touch arms the alarm.
let audio: AudioContext | null = null;
function arm(): boolean {
  try {
    audio ??= new AudioContext();
    if (audio.state === "suspended") void audio.resume();
    const blip = audio.createBufferSource();
    blip.buffer = audio.createBuffer(1, 1, 22050);
    blip.connect(audio.destination);
    blip.start(0);
    return true;
  } catch {
    return false;
  }
}

function beep() {
  if (!audio || audio.state !== "running") return;
  const at = audio.currentTime;
  for (const [start, hz] of [[0, 880], [0.3, 1175], [0.6, 880]] as const) {
    const tone = audio.createOscillator();
    const gain = audio.createGain();
    tone.type = "square";
    tone.frequency.value = hz;
    gain.gain.setValueAtTime(0.0001, at + start);
    gain.gain.exponentialRampToValueAtTime(0.6, at + start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + start + 0.25);
    tone.connect(gain).connect(audio.destination);
    tone.start(at + start);
    tone.stop(at + start + 0.27);
  }
}

function left(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
}

// Kitchen timers: a strip everyone can see across the room, plus the picker.
export function KitchenTimers({ server: shown, people, theme, picking, onClose }: { server: DisplayTimer[]; people: TimerPerson[]; theme: Theme; picking: boolean; onClose: () => void }) {
  const [added, setAdded] = useState<DisplayTimer[]>([]);
  const [stopped, setStopped] = useState<string[]>([]);
  const [now, setNow] = useState(() => Date.now());
  const [armed, setArmed] = useState(false);
  const [name, setName] = useState("");
  const [other, setOther] = useState("");
  const [failed, setFailed] = useState(false);
  // Who it's for: "" is just the screen, "both" is everyone listed, else one person's id.
  const [who, setWho] = useState("");
  const busy = useRef(false);
  const chosen = people.filter((p) => who === "both" || p.id === who);
  const noText = chosen.filter((p) => !p.texts).map((p) => p.name);
  const close = () => {
    setWho("");
    onClose();
  };

  // While a timer runs, GVAS is asked every few seconds, so one stopped by text stops here too.
  const [quick, setQuick] = useState<{ list: DisplayTimer[]; from: DisplayTimer[] } | null>(null);
  const server = quick && quick.from === shown ? quick.list : shown;
  const seen = new Set(server.map((t) => t.id));
  // Once GVAS lists a timer started here, it alone says whether it's still going.
  if (added.some((t) => seen.has(t.id))) setAdded(added.filter((t) => !seen.has(t.id)));
  const timers = [...server, ...added.filter((t) => !seen.has(t.id))]
    .filter((t) => !stopped.includes(t.id) && Date.parse(t.ends_at) + RING_MS > now)
    .sort((a, b) => Date.parse(a.ends_at) - Date.parse(b.ends_at));
  const ringing = timers.filter((t) => Date.parse(t.ends_at) <= now);
  const live = timers.length > 0;

  useEffect(() => {
    if (!live) return;
    let gone = false;
    const check = async () => {
      try {
        const res = await fetch("/display/timers", { cache: "no-store" });
        if (res.status !== 200) return;
        const list = (await res.json()) as DisplayTimer[];
        if (!gone && Array.isArray(list)) setQuick({ list, from: shown });
      } catch {}
    };
    const t = setInterval(check, QUICK_MS);
    return () => {
      gone = true;
      clearInterval(t);
    };
  }, [live, shown]);

  // Only the strip ticks each second, never the whole screen.
  useEffect(() => {
    if (!live) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [live]);

  // Safari can silence the sound again after the app was in the background; the next tap turns it back on.
  useEffect(() => {
    const on = () => {
      if (audio?.state !== "running" && arm()) setArmed(true);
    };
    const check = () => setArmed(audio?.state === "running");
    window.addEventListener("touchend", on, { passive: true });
    window.addEventListener("click", on);
    document.addEventListener("visibilitychange", check);
    return () => {
      window.removeEventListener("touchend", on);
      window.removeEventListener("click", on);
      document.removeEventListener("visibilitychange", check);
    };
  }, []);

  const ring = ringing.length > 0;
  useEffect(() => {
    if (!ring) return;
    const ding = () => {
      if (audio?.state !== "running") setArmed(false);
      beep();
    };
    ding();
    const t = setInterval(ding, 1500);
    return () => clearInterval(t);
  }, [ring]);

  const start = async (minutes: number) => {
    if (busy.current || !(minutes > 0) || minutes > 720) return;
    busy.current = true;
    setFailed(false);
    try {
      const res = await fetch("/display/timers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ label: name.trim() || "Timer", seconds: Math.round(minutes * 60), text_to: chosen.filter((p) => p.texts).map((p) => p.id) }),
      });
      if (!res.ok) throw new Error();
      const timer = (await res.json()) as DisplayTimer;
      setAdded((a) => [...a, timer]);
      setName("");
      setOther("");
      setWho("");
      onClose();
    } catch {
      setFailed(true);
    } finally {
      busy.current = false;
    }
  };

  const stop = (id: string) => {
    setStopped((s) => [...s, id]);
    void fetch(`/display/timers/${encodeURIComponent(id)}`, { method: "DELETE" }).catch(() => {});
  };

  const chip = "flex h-12 items-center rounded-xl border px-3 text-[18px] font-semibold";
  return (
    <>
      {live && (
        // data-draft: the screen doesn't reload itself onto a new version while a timer runs.
        <div data-draft className={`pointer-events-none fixed inset-x-24 bottom-3 flex flex-wrap justify-center gap-2 [&>*]:pointer-events-auto ${ring ? "z-[85]" : "z-[66]"}`} aria-live="polite">
          {timers.map((t) => {
            const done = Date.parse(t.ends_at) <= now;
            return (
              <div
                key={t.id}
                className={`flex items-center gap-3 rounded-2xl border py-1.5 pl-4 pr-1.5 shadow-lg ${done ? "animate-pulse" : ""}`}
                style={done ? { background: "#b3261e", borderColor: "#7a1a14", color: "#fff" } : { background: theme.panel, borderColor: theme.line, color: theme.ink }}
              >
                <span className="text-[20px] font-semibold">{t.label}</span>
                <span className="text-[30px] font-bold tabular-nums leading-none">{done ? "Done!" : left(Date.parse(t.ends_at) - now)}</span>
                <button
                  type="button"
                  onClick={() => stop(t.id)}
                  aria-label={`Stop ${t.label} timer`}
                  className="flex h-11 min-w-11 items-center justify-center rounded-xl border px-3 text-[17px] font-semibold"
                  style={done ? { background: "#fff", color: "#b3261e", borderColor: "#fff" } : { borderColor: theme.line, color: theme.muted }}
                >
                  {done ? "Stop" : "✕"}
                </button>
              </div>
            );
          })}
          {!armed && (
            <span className="self-center rounded-xl px-3 py-2 text-[14px]" style={{ background: theme.panel, color: theme.muted }}>
              Tap the screen once to turn on the timer sound.
            </span>
          )}
        </div>
      )}
      {picking && (
        <div className="fixed inset-0 z-[75] flex items-center justify-center bg-black/40 p-4" onClick={(e) => e.target === e.currentTarget && close()}>
          <div data-draft role="dialog" aria-label="Kitchen timer" className="max-h-full w-[min(560px,94vw)] overflow-y-auto rounded-2xl border p-5 shadow-2xl" style={{ background: theme.panel, borderColor: theme.line, color: theme.ink }}>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-[22px] font-bold">Kitchen timer</h2>
              <CloseX onClose={close} className="" style={{ background: theme.panel, borderColor: theme.line, color: theme.ink }} />
            </div>
            <label className="mb-3 block text-[15px]" style={{ color: theme.muted }}>
              Name (optional)
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={40}
                placeholder="Pasta"
                className="mt-1 block h-12 w-full rounded-xl border px-3 text-[18px]"
                style={{ borderColor: theme.line, background: theme.bg, color: theme.ink }}
              />
            </label>
            {people.length > 0 && (
              <div className="mb-3">
                <div className="mb-1 text-[15px]" style={{ color: theme.muted }}>
                  Who is it for?
                </div>
                <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Who is it for?">
                  {[{ id: "", name: "Just the screen" }, ...people, ...(people.length === 2 ? [{ id: "both", name: "Both" }] : [])].map((p) => (
                    <button
                      key={p.id || "screen"}
                      type="button"
                      role="radio"
                      aria-checked={who === p.id}
                      onClick={() => setWho(p.id)}
                      className={chip}
                      style={who === p.id ? { background: "#2f6b3a", borderColor: "#2f6b3a", color: "#fff" } : { borderColor: theme.line, background: theme.bg }}
                    >
                      {p.name}
                    </button>
                  ))}
                </div>
                {noText.length > 0 && (
                  <p className="mt-2 text-[15px]" style={{ color: theme.muted }}>
                    {noText.join(" and ")} {noText.length === 1 ? "hasn't" : "haven't"} said YES to Oma&apos;s texts yet, so no text goes to {noText.length === 1 ? noText[0] : "them"}. The screen still rings.
                  </p>
                )}
              </div>
            )}
            <div className="grid grid-cols-3 gap-2">
              {MINUTES.map((m) => (
                <button key={m} type="button" onClick={() => void start(m)} className={`${chip} justify-center`} style={{ borderColor: theme.line, background: theme.bg }}>
                  {m === 60 ? "1 hour" : `${m} min`}
                </button>
              ))}
            </div>
            <div className="mt-3 flex items-center gap-2">
              <input
                value={other}
                onChange={(e) => setOther(e.target.value.replace(/[^\d.]/g, ""))}
                inputMode="decimal"
                placeholder="Other"
                aria-label="Other minutes"
                className="h-12 w-28 rounded-xl border px-3 text-[18px]"
                style={{ borderColor: theme.line, background: theme.bg, color: theme.ink }}
              />
              <span className="text-[16px]">min</span>
              <button type="button" onClick={() => void start(Number(other))} disabled={!(Number(other) > 0 && Number(other) <= 720)} className={`${chip} ml-auto disabled:opacity-40`} style={{ background: "#2f6b3a", borderColor: "#2f6b3a", color: "#fff" }}>
                Start
              </button>
            </div>
            {failed && <p className="mt-3 text-[15px] text-[#b3261e]">That didn&apos;t start. Try again.</p>}
          </div>
        </div>
      )}
    </>
  );
}
