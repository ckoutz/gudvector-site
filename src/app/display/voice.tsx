"use client";

import { useRef, useState } from "react";
import type { VoiceReply } from "@/lib/household";
import { CloseX } from "./close-x";
import { pcmReader } from "./pcm";
import type { Theme } from "./counter";

// Tap to talk: listening ends on a second tap, after QUIET_MS of quiet once
// speech was heard, after NOTHING_MS with no speech at all, or at MAX_MS
// whatever the room sounds like.
const MAX_MS = 20_000;
const QUIET_MS = 1_500;
const NOTHING_MS = 6_000;
// Speech must be well above the room's background level (see listen).
const CALIBRATE_MS = 300;
const FLOOR_TICKS = 60;
const SPEECH_MS = 150;
const TICK_MS = 50;
const level = (floor: number) => Math.max(0.015, floor * 2.5);

let speaker: AudioContext | null = null;

// Safari plays sound only from a context first resumed inside a tap.
function unlock() {
  const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return;
  speaker ??= new Ctx();
  if (speaker.state !== "running") void speaker.resume().catch(() => {});
}

async function play(audio: string) {
  if (!audio || !speaker) return;
  try {
    const bytes = Uint8Array.from(atob(audio), (ch) => ch.charCodeAt(0));
    const source = speaker.createBufferSource();
    source.buffer = await speaker.decodeAudioData(bytes.buffer);
    source.connect(speaker.destination);
    source.start();
  } catch {}
}

async function ask(path: string, init: RequestInit): Promise<VoiceReply | null> {
  const res = await fetch(path, { method: "POST", ...init }).catch(() => null);
  return res?.ok ? ((await res.json()) as VoiceReply) : null;
}

const JSON_TYPE = { "Content-Type": "application/json" };

// Plays Oma's answer as its first audio arrives; if none came, the whole reply as before.
async function playAsItComes() {
  const ctx = speaker;
  if (!ctx) return;
  let started = false;
  try {
    const res = await fetch("/display/voice/say", { method: "POST", headers: JSON_TYPE, body: "{}" });
    if (!res.ok || !res.body) throw new Error("no stream");
    const rate = Number(res.headers.get("x-sample-rate")) || 24_000;
    const read = pcmReader();
    const pieces = res.body.getReader();
    let at = 0;
    for (;;) {
      const { done, value } = await pieces.read();
      if (done) break;
      const samples = read(value);
      if (!samples.length) continue;
      const buffer = ctx.createBuffer(1, samples.length, rate);
      buffer.getChannelData(0).set(samples);
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(ctx.destination);
      if (at < ctx.currentTime) at = ctx.currentTime + 0.1;
      source.start(at);
      at += buffer.duration;
      started = true;
    }
  } catch {}
  if (started) return;
  const whole = await ask("/display/voice/say", { headers: JSON_TYPE, body: JSON.stringify({ whole: true }) });
  if (whole) await play(whole.audio);
}

// Tap the mic to talk; the mic is on only while it shows Listening.
// onChanged: after every answer, since a YES may have changed what the screen shows.
export function OmaVoice({ theme, onChanged }: { theme: Theme; onChanged: () => void }) {
  const [state, setState] = useState<"idle" | "listening" | "thinking">("idle");
  const [said, setSaid] = useState<VoiceReply | null>(null);
  const [problem, setProblem] = useState("");
  const [ended, setEnded] = useState("");
  const starting = useRef(false);
  const stopMeter = useRef<(() => void) | null>(null);
  const rec = useRef<{ recorder: MediaRecorder; stream: MediaStream; chunks: Blob[]; send: boolean; timers: number[] } | null>(null);

  const answer = (reply: VoiceReply | null) => {
    setState("idle");
    if (!reply) return setProblem("Oma couldn't answer just now. Try again.");
    setSaid(reply);
    onChanged();
    void (reply.stream ? playAsItComes() : play(reply.audio));
  };

  const start = async () => {
    if (rec.current || starting.current || state !== "idle") return;
    starting.current = true;
    unlock();
    setProblem("");
    setSaid(null);
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      starting.current = false;
      return setProblem("The microphone is off. Allow it in Settings → Safari → Microphone.");
    }
    if (!starting.current) return stream.getTracks().forEach((t) => t.stop());
    starting.current = false;
    const recorder = new MediaRecorder(stream);
    const chunks: Blob[] = [];
    const r = { recorder, stream, chunks, send: true, timers: [] as number[] };
    recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    recorder.onstop = () => {
      stream.getTracks().forEach((t) => t.stop());
      const clip = new Blob(chunks, { type: recorder.mimeType || "audio/mp4" });
      chunks.length = 0;
      if (!r.send) return;
      if (!clip.size) return setState("idle");
      setState("thinking");
      void ask("/display/voice", { headers: { "Content-Type": clip.type.split(";")[0] }, body: clip }).then(answer);
    };
    recorder.start();
    rec.current = r;
    r.timers.push(window.setTimeout(() => stop("cap"), MAX_MS));
    listen(stream, r.timers);
    setState("listening");
  };

  // Watches the loudness so it can stop by itself. Without Web Audio only a
  // tap or the cap ends it.
  function listen(stream: MediaStream, timers: number[]) {
    if (!speaker) return;
    const meter = speaker.createAnalyser();
    meter.fftSize = 1024;
    const source = speaker.createMediaStreamSource(stream);
    source.connect(meter);
    const buf = new Float32Array(meter.fftSize);
    const began = performance.now();
    // The room's level is the quietest moment of the last few seconds, so a
    // steady hum (dishwasher, fan) is the floor and only speech rises above it.
    const recent: number[] = [];
    let loud = 0;
    let peak = 0;
    let spoke = false;
    let live = false;
    let last = began;
    const tick = window.setInterval(() => {
      meter.getFloatTimeDomainData(buf);
      let sum = 0;
      for (const v of buf) sum += v * v;
      const rms = Math.sqrt(sum / buf.length);
      const now = performance.now();
      // The mic can hand over pure zeros while it warms up; zeros after that
      // (a mic that gates silence) are the room's floor.
      if (rms > 1e-5) live = true;
      if (live) {
        recent.push(rms);
        if (recent.length > FLOOR_TICKS) recent.shift();
        peak = Math.max(peak, rms);
      }
      if (recent.length * TICK_MS >= CALIBRATE_MS) {
        if (rms > level(Math.min(...recent))) {
          loud += TICK_MS;
          if (loud >= SPEECH_MS) spoke = true;
          if (spoke) last = now;
          return;
        }
        loud = 0;
      }
      if (spoke && now - last >= QUIET_MS) stop("quiet");
      // Something loud but never clearly above the room: send it rather than lose it.
      else if (!spoke && now - began >= NOTHING_MS) stop(peak > 0.05 ? "quiet" : "nothing");
    }, TICK_MS);
    timers.push(tick);
    stopMeter.current = () => {
      window.clearInterval(tick);
      source.disconnect();
    };
  }

  function stop(why: "tap" | "quiet" | "cap" | "nothing") {
    starting.current = false;
    const r = rec.current;
    if (!r) return;
    rec.current = null;
    r.timers.forEach((t) => window.clearTimeout(t));
    stopMeter.current?.();
    stopMeter.current = null;
    setEnded(why);
    if (why === "nothing") {
      r.send = false;
      setState("idle");
      setProblem("I didn't hear anything. Tap the mic to try again.");
    }
    if (r.recorder.state !== "inactive") r.recorder.stop();
    else r.stream.getTracks().forEach((t) => t.stop());
  }

  const reply = (text: "YES" | "No") => {
    unlock();
    setState("thinking");
    void ask("/display/voice/text", { headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text }) }).then(answer);
  };

  const asksYes = Boolean(said && /\bYES\b/.test(said.reply));
  const open = Boolean(said || problem || state !== "idle");
  return (
    <div className="fixed bottom-4 left-4 z-[66] flex max-w-[min(420px,80vw)] flex-col items-start gap-2" data-draft={open ? "" : undefined} data-ended={ended || undefined}>
      {open && (
        <div role="status" aria-live="polite" className="relative rounded-2xl border p-4 pr-16 text-[17px] shadow-lg" style={{ background: theme.panel, borderColor: theme.line, color: theme.ink }}>
          {state !== "listening" && (
            <CloseX
              onClose={() => {
                setSaid(null);
                setProblem("");
              }}
              style={{ background: theme.panel, borderColor: theme.line, color: theme.ink }}
            />
          )}
          {state === "listening" && (
            <>
              <p className="text-[20px] font-bold" style={{ color: "#c62828" }}>Listening…</p>
              <p className="text-[15px]" style={{ color: theme.muted }}>Tap the mic when you&apos;re done.</p>
            </>
          )}
          {state === "thinking" && <p style={{ color: theme.muted }}>Oma is thinking…</p>}
          {problem && <p>{problem}</p>}
          {said && state === "idle" && (
            <>
              {said.heard && <p className="mb-1 text-[15px]" style={{ color: theme.muted }}>“{said.heard}”</p>}
              <p className="whitespace-pre-line">{said.reply}</p>
              <div className="mt-3 flex gap-2">
                {asksYes && (
                  <>
                    <button type="button" onClick={() => reply("YES")} className="h-11 rounded-xl px-5 font-bold text-white" style={{ background: "#2f6b3a" }}>YES</button>
                    <button type="button" onClick={() => reply("No")} className="h-11 rounded-xl border px-5 font-semibold" style={{ borderColor: theme.line }}>No</button>
                  </>
                )}
              </div>
            </>
          )}
        </div>
      )}
      <button
        type="button"
        aria-label={state === "listening" ? "Stop listening" : "Tap to talk to Oma"}
        data-tour="talk"
        aria-pressed={state === "listening"}
        onClick={() => (state === "listening" ? stop("tap") : void start())}
        disabled={state === "thinking"}
        className="relative flex h-16 w-16 select-none items-center justify-center rounded-full border-2 shadow-md disabled:opacity-60"
        style={{ background: state === "listening" ? "#c62828" : theme.panel, borderColor: state === "listening" ? "#c62828" : theme.line, color: state === "listening" ? "#fff" : theme.ink }}
      >
        {state === "listening" && <span aria-hidden className="pointer-events-none absolute -inset-1 animate-ping rounded-full border-4" style={{ borderColor: "#c62828" }} />}
        <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
          <rect x="9" y="3" width="6" height="11" rx="3" />
          <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
        </svg>
      </button>
    </div>
  );
}

// "Hear it" in Settings: Oma's voice saying a short sample.
export function HearIt() {
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        unlock();
        const sample = await ask("/display/voice/sample", { headers: { "Content-Type": "application/json" }, body: "{}" });
        setBusy(false);
        if (sample) void play(sample.audio);
      }}
      className="mt-3 min-h-11 rounded-xl border border-[#d8d1c2] bg-white px-4 text-[16px] font-semibold disabled:opacity-50"
    >
      {busy ? "Loading…" : "▶︎ Hear it"}
    </button>
  );
}
