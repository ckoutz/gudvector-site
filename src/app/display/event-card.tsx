"use client";

import { CloseX } from "./close-x";
import { useEffect, useState, type CSSProperties } from "react";
import QRCode from "qrcode";
import type { DisplayData, DisplayEvent } from "@/lib/household";
import { isPilot } from "@/lib/pilot-flag";
import type { Theme } from "./counter";

const shiftDay = (d: string, n: number) => {
  const t = new Date(`${d}T00:00:00Z`);
  t.setUTCDate(t.getUTCDate() + n);
  return t.toISOString().slice(0, 10);
};

export const appleMaps = (address: string) => `https://maps.apple.com/?q=${encodeURIComponent(address)}`;

// A tapped event: title, time, whose calendar, address (with a QR code that
// opens it in Maps) and notes; tap outside to close. Family and allowed
// calendars also get Edit and Delete (Delete asks first; Google keeps it in
// its trash for 30 days). A status (Working, Vacation…) gets Remove instead:
// just the tapped day or the whole range, then Yes; it changes Google too.
export function EventCard({ data, e, when, theme, onClose, onEdit, onDeleted, status, day, onRemoved }: { data: DisplayData; e: DisplayEvent; when: string; theme: Theme; onClose: () => void; onEdit?: () => void; onDeleted: () => void; status?: string; day?: string; onRemoved?: (undo: string, whole: boolean) => void }) {
  const [qr, setQr] = useState<string | null>(null);
  const [step, setStep] = useState<"card" | "confirm" | "deleting" | "remove" | "removeYes" | "removing">("card");
  const [whole, setWhole] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const address = e.location?.trim() ?? "";
  useEffect(() => {
    if (!address) return;
    let live = true;
    QRCode.toString(appleMaps(address), { type: "svg", margin: 1, width: 112 }).then((svg) => live && setQr(svg), () => {});
    return () => {
      live = false;
    };
  }, [address]);
  // A card left open on the wall screen goes away by itself.
  useEffect(() => {
    if (step === "deleting" || step === "removing") return;
    const t = setTimeout(onClose, 60_000);
    return () => clearTimeout(t);
  }, [step, onClose]);
  const owner = data.members.find((m) => m.id === e.member_id);
  const calendar = !owner || owner.is_group ? "Family calendar" : `${owner.name}'s calendar`;
  const box: CSSProperties = { background: theme.panel, borderColor: theme.line, color: theme.ink };
  const remove = async () => {
    if (!e.ref) return;
    setStep("deleting");
    setError(null);
    try {
      const res = await fetch("/display/events/delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ member_id: e.member_id, ref: e.ref }),
        cache: "no-store",
      });
      if (res.ok) return onDeleted();
      setError(res.status === 403 ? "This screen can't change that calendar." : "Couldn't delete it, try again.");
    } catch {
      setError("Couldn't reach the calendar, try again.");
    }
    setStep("confirm");
  };
  // All-day dates are "YYYY-MM-DD"; the end is the day after the last.
  const dayName = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
  const first = e.start.slice(0, 10);
  const last = shiftDay(e.end.slice(0, 10), -1);
  const oneDay = first === last;
  const pickDay = day && day >= first && day <= last ? day : null;
  const clear = async () => {
    if (!e.ref || !onRemoved) return;
    setStep("removing");
    setError(null);
    try {
      const res = await fetch("/display/events/clear-status", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ member_id: e.member_id, ref: e.ref, day: whole ? null : pickDay }),
        cache: "no-store",
      });
      const json = (await res.json().catch(() => ({}))) as { undo?: string; error?: string };
      if (res.ok && json.undo) return onRemoved(json.undo, whole);
      setError(json.error ?? (res.status === 403 ? "This screen can't change that calendar." : "Couldn't remove it, try again."));
    } catch {
      setError("Couldn't reach the calendar, try again.");
    }
    setStep("removeYes");
  };
  const busy = step === "deleting" || step === "removing";
  const choice = "rounded-full border px-5 py-3 text-left text-[17px]";
  return (
    <div data-noswipe className="fixed inset-0 z-50 flex items-center justify-center bg-black/30" onClick={(ev) => ev.target === ev.currentTarget && !busy && onClose()}>
      <div role="dialog" aria-label={e.title} className="relative w-[min(560px,90vw)] rounded-2xl border p-5 pr-16 shadow-2xl" style={box}>
        {!busy && <CloseX onClose={onClose} style={{ background: box.background, borderColor: box.borderColor, color: box.color }} />}
        {step === "card" ? (
          <>
            <div className="flex items-start gap-4">
              <div className="min-w-0 flex-1">
                <h2 className="text-[24px] font-semibold leading-tight">{e.title}</h2>
                <p className="mt-1 text-[17px]">{when}</p>
                <p className="text-[15px]" style={{ color: theme.muted }}>{calendar}</p>
                {address && (
                  <a href={appleMaps(address)} target="_blank" rel="noreferrer" className="mt-3 block text-[17px] underline">{address}</a>
                )}
              </div>
              {address && qr && <div aria-label="Scan to open in Maps" className="shrink-0 rounded-lg bg-white p-1" dangerouslySetInnerHTML={{ __html: qr }} />}
            </div>
            {e.notes?.trim() && <p className="mt-3 max-h-48 overflow-y-auto whitespace-pre-line text-[16px]">{e.notes.trim()}</p>}
            <div className="mt-5 flex justify-end gap-2">
              {e.editable && e.ref && status && onRemoved && (
                <button type="button" onClick={() => (oneDay || !pickDay ? (setWhole(true), setStep("removeYes")) : setStep("remove"))} className="rounded-full border px-5 py-3 text-[17px]" style={{ borderColor: theme.line, color: theme.night ? "#f3b48c" : "#8a3b12" }}>Remove</button>
              )}
              {e.editable && e.ref && status && onRemoved && onEdit && <button type="button" onClick={onEdit} className="rounded-full border px-5 py-3 text-[17px]" style={{ borderColor: theme.line }}>Edit</button>}
              {e.editable && e.ref && !status && (
                <>
                  <button type="button" onClick={() => setStep("confirm")} className="rounded-full border px-5 py-3 text-[17px]" style={{ borderColor: theme.line, color: theme.night ? "#f3b48c" : "#8a3b12" }}>Delete</button>
                  {onEdit && <button type="button" onClick={onEdit} className="rounded-full border px-5 py-3 text-[17px]" style={{ borderColor: theme.line }}>Edit</button>}
                </>
              )}
              <button type="button" onClick={onClose} className="rounded-full px-6 py-3 text-[17px] font-semibold text-white" style={{ background: "#2f6b3a" }}>Close</button>
            </div>
          </>
        ) : step === "remove" ? (
          <>
            <p className="text-[20px] leading-snug">Remove &quot;{status}&quot;:</p>
            <div className="mt-4 flex flex-col gap-2">
              <button type="button" onClick={() => (setWhole(false), setStep("removeYes"))} className={choice} style={{ borderColor: theme.line }}>Just this day ({dayName(pickDay ?? first)})</button>
              <button type="button" onClick={() => (setWhole(true), setStep("removeYes"))} className={choice} style={{ borderColor: theme.line }}>The whole range ({dayName(first)} to {dayName(last)})</button>
            </div>
            <div className="mt-4 flex justify-end">
              <button type="button" onClick={() => setStep("card")} className="rounded-full border px-5 py-3 text-[17px]" style={{ borderColor: theme.line }}>Keep it</button>
            </div>
          </>
        ) : step === "removeYes" || step === "removing" ? (
          <>
            <p className="text-[20px] leading-snug">
              Remove &quot;{status}&quot; {whole ? (oneDay ? `on ${dayName(first)}` : `from ${dayName(first)} to ${dayName(last)}`) : `on ${dayName(pickDay ?? first)} only`}? It changes {calendar === "Family calendar" ? "the Family calendar" : calendar}{isPilot ? "" : " in Google"} too.
            </p>
            {error && <p className="mt-2 text-[15px] font-semibold" style={{ color: theme.night ? "#f3b48c" : "#8a3b12" }}>{error}</p>}
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" disabled={busy} onClick={() => setStep("card")} className="rounded-full border px-5 py-3 text-[17px]" style={{ borderColor: theme.line }}>Keep it</button>
              <button type="button" disabled={busy} onClick={clear} className="rounded-full px-6 py-3 text-[17px] font-semibold text-white" style={{ background: "#a3361f" }}>
                {step === "removing" ? "Removing…" : "Yes"}
              </button>
            </div>
          </>
        ) : (
          <>
            <p className="text-[20px] leading-snug">Delete &quot;{e.title}&quot;? This can&apos;t be undone.</p>
            {error && <p className="mt-2 text-[15px] font-semibold" style={{ color: theme.night ? "#f3b48c" : "#8a3b12" }}>{error}</p>}
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" disabled={step === "deleting"} onClick={() => setStep("card")} className="rounded-full border px-5 py-3 text-[17px]" style={{ borderColor: theme.line }}>Keep it</button>
              <button type="button" disabled={step === "deleting"} onClick={remove} className="rounded-full px-6 py-3 text-[17px] font-semibold text-white" style={{ background: "#a3361f" }}>
                {step === "deleting" ? "Deleting…" : "Delete"}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
