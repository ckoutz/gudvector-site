"use client";

import { useRef, useState } from "react";
import type { VoiceReply } from "@/lib/household";
import { CloseX } from "./close-x";
import type { Theme } from "./counter";

const MAX_MS = 15_000;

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

// Hold the mic button and talk; the mic is on only while it's held.
export function OmaVoice({ theme }: { theme: Theme }) {
  const [state, setState] = useState<"idle" | "listening" | "thinking">("idle");
  const [said, setSaid] = useState<VoiceReply | null>(null);
  const [problem, setProblem] = useState("");
  const held = useRef(false);
  const rec = useRef<{ recorder: MediaRecorder; stream: MediaStream; chunks: Blob[]; timer: number } | null>(null);

  const answer = (reply: VoiceReply | null) => {
    setState("idle");
    if (!reply) return setProblem("Oma couldn't answer just now. Try again.");
    setSaid(reply);
    void play(reply.audio);
  };

  const start = async () => {
    if (rec.current || state !== "idle") return;
    held.current = true;
    unlock();
    setProblem("");
    setSaid(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!held.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      const recorder = new MediaRecorder(stream);
      const chunks: Blob[] = [];
      recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const clip = new Blob(chunks, { type: recorder.mimeType || "audio/mp4" });
        chunks.length = 0;
        if (!clip.size) return setState("idle");
        setState("thinking");
        void ask("/display/voice", { headers: { "Content-Type": clip.type.split(";")[0] }, body: clip }).then(answer);
      };
      recorder.start();
      rec.current = { recorder, stream, chunks, timer: window.setTimeout(stop, MAX_MS) };
      setState("listening");
    } catch {
      setProblem("The microphone is off. Allow it in Settings → Safari → Microphone.");
    }
  };

  function stop() {
    held.current = false;
    const r = rec.current;
    if (!r) return;
    rec.current = null;
    window.clearTimeout(r.timer);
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
    <div className="fixed bottom-4 left-4 z-[66] flex max-w-[min(420px,80vw)] flex-col items-start gap-2" data-draft={open ? "" : undefined}>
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
          {state === "listening" && <p className="font-semibold">Listening… let go when you&apos;re done.</p>}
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
        aria-label="Hold to talk to Oma"
        onPointerDown={(e) => {
          e.preventDefault();
          void start();
        }}
        onPointerUp={stop}
        onPointerCancel={stop}
        onPointerLeave={stop}
        onContextMenu={(e) => e.preventDefault()}
        className="flex h-16 w-16 touch-none select-none items-center justify-center rounded-full border-2 shadow-md"
        style={{ background: state === "listening" ? "#c62828" : theme.panel, borderColor: state === "listening" ? "#c62828" : theme.line, color: state === "listening" ? "#fff" : theme.ink }}
      >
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
