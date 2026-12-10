"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { demoName } from "@/lib/demo";
import type { LiveFlight } from "@/lib/household";

// This iPad's own choices: both start Off.
const SOUND = "oma.flightSound";
const LANDING = "oma.landingChime";
// What the screen last saw of today's flight, so each takeoff dings at most once.
const SEEN = "oma.flightSeen";
// A takeoff spotted after a longer gap (screen off, asleep) may be old: no ding.
const GAP = 20 * 60_000;

let audio: AudioContext | null = null;

function arm() {
  try {
    audio ??= new AudioContext();
    void audio.resume();
  } catch {}
}

// A soft two-note chime at the iPad's own volume. Only while the screen is on.
function chime(kind: "takeoff" | "landing", test = false) {
  if (!audio || document.hidden || (!test && audio.state !== "running")) return;
  const notes = kind === "takeoff" ? [659.25, 987.77] : [783.99, 523.25];
  notes.forEach((hz, i) => {
    const at = audio!.currentTime + 0.05 + i * 0.28;
    const tone = audio!.createOscillator();
    const level = audio!.createGain();
    tone.type = "sine";
    tone.frequency.value = hz;
    level.gain.setValueAtTime(0.0001, at);
    level.gain.exponentialRampToValueAtTime(0.35, at + 0.02);
    level.gain.exponentialRampToValueAtTime(0.0001, at + 1.2);
    tone.connect(level).connect(audio!.destination);
    tone.start(at);
    tone.stop(at + 1.25);
  });
}

const quiet = (d = new Date()) => d.getHours() >= 21 || d.getHours() < 7;
const isOn = (k: string) => localStorage.getItem(k) === "on";

function useSetting(k: string) {
  const on = useSyncExternalStore(
    (changed) => {
      window.addEventListener("storage", changed);
      window.addEventListener("oma-setting", changed);
      return () => {
        window.removeEventListener("storage", changed);
        window.removeEventListener("oma-setting", changed);
      };
    },
    () => isOn(k),
    () => false,
  );
  const set = (v: boolean) => {
    localStorage.setItem(k, v ? "on" : "off");
    window.dispatchEvent(new Event("oma-setting"));
  };
  return [on, set] as const;
}

type Seen = { key: string; up: boolean; at: number; took: boolean; landed: boolean };

// Dings once when Cam's plane is first seen in the air after being on the ground (or
// unseen); never for a flight already flying when it was typed in.
export function useFlightSound(live: LiveFlight | null) {
  useEffect(() => {
    // iPad Safari only lets sound start on the tap's release, so arm on every stage of it.
    const stages = ["pointerdown", "touchend", "click"] as const;
    for (const stage of stages) window.addEventListener(stage, arm, { capture: true });
    return () => {
      for (const stage of stages) window.removeEventListener(stage, arm, { capture: true });
    };
  }, []);
  useEffect(() => {
    if (!live?.flight) return;
    const key = `${live.flight.callsign}|${live.flight.day}`;
    const up = live.found && live.airborne;
    const now = Date.now();
    let seen: Seen | null = null;
    try {
      seen = JSON.parse(localStorage.getItem(SEEN) ?? "null") as Seen | null;
    } catch {}
    const next: Seen = seen?.key === key ? { ...seen, up, at: now } : { key, up, at: now, took: up, landed: false };
    if (seen?.key === key) {
      const fresh = now - seen.at <= GAP;
      const may = fresh && isOn(SOUND) && !quiet();
      if (up && !seen.up && !seen.took) {
        next.took = true;
        if (may) chime("takeoff");
      } else if (live.found && !live.airborne && seen.took && !seen.landed) {
        next.landed = true;
        if (may && isOn(LANDING)) chime("landing");
      }
    }
    localStorage.setItem(SEEN, JSON.stringify(next));
  }, [live]);
}

export function FlightSoundSettings({ box, h2 }: { box: string; h2: string }) {
  const [sound, setSound] = useSetting(SOUND);
  const [landing, setLanding] = useSetting(LANDING);
  const [tried, setTried] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const pill = (on: boolean) =>
    `min-h-11 rounded-xl border px-4 text-[16px] font-semibold ${on ? "border-[#2f6b3a] bg-[#2f6b3a] text-white" : "border-[#e7e1d4] bg-white text-[#24211c]"}`;
  const toggle = (label: string, on: boolean, set: (v: boolean) => void) => (
    <div className="mt-3 flex items-center gap-3">
      <span className="flex-1 text-[17px]">{label}</span>
      <button type="button" aria-pressed={!on} onClick={() => set(false)} className={pill(!on)}>Off</button>
      <button type="button" aria-pressed={on} onClick={() => set(true)} className={pill(on)}>On</button>
    </div>
  );
  return (
    <section className={box}>
      <h2 className={h2}>Flight sound</h2>
      <p className="text-[16px] text-[#6b665c]">
        A soft ding when {demoName("Cam's")} plane takes off, at the iPad&apos;s own volume. Never between 9 PM and 7 AM, never with the screen off, and not for a flight already in the air when it was typed in. After the screen wakes up, the first tap anywhere turns sound on.
      </p>
      {toggle("Flight sound", sound, setSound)}
      {toggle("Landing chime too", landing, setLanding)}
      <button
        type="button"
        onClick={() => {
          arm();
          chime("takeoff", true);
          setTried(true);
          clearTimeout(timer.current);
          timer.current = setTimeout(() => setTried(false), 4000);
        }}
        className="mt-4 min-h-11 rounded-xl bg-[#2f6b3a] px-5 text-[16px] font-semibold text-white"
      >
        Test sound
      </button>
      {tried && <p className="mt-2 text-[14px] text-[#6b665c]">Didn&apos;t hear it? Turn the iPad&apos;s volume up and tap Test sound again.</p>}
    </section>
  );
}
