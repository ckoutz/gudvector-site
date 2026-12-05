"use client";

import { CloseX } from "./close-x";
import { useEffect, useState, type CSSProperties } from "react";
import QRCode from "qrcode";
import type { DisplayData, DisplayEvent } from "@/lib/household";
import type { Theme } from "./counter";
import { isSample, SampleTag } from "./sample-tag";

export const appleMaps = (address: string) => `https://maps.apple.com/?q=${encodeURIComponent(address)}`;

// A tapped event: title, time, whose calendar, address (with a QR code that
// opens it in Maps) and notes; tap outside to close. Family and allowed
// calendars also get Edit and Delete (Delete asks first; Google keeps it in
// its trash for 30 days).
export function EventCard({ data, e, when, theme, onClose, onEdit, onDeleted }: { data: DisplayData; e: DisplayEvent; when: string; theme: Theme; onClose: () => void; onEdit?: () => void; onDeleted: () => void }) {
  const [qr, setQr] = useState<string | null>(null);
  const [step, setStep] = useState<"card" | "confirm" | "deleting">("card");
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
    if (step === "deleting") return;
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
  return (
    <div data-noswipe className="fixed inset-0 z-50 flex items-center justify-center bg-black/30" onClick={(ev) => ev.target === ev.currentTarget && step !== "deleting" && onClose()}>
      <div role="dialog" aria-label={e.title} className="relative w-[min(560px,90vw)] rounded-2xl border p-5 pr-16 shadow-2xl" style={box}>
        {step !== "deleting" && <CloseX onClose={onClose} style={{ background: box.background, borderColor: box.borderColor, color: box.color }} />}
        {step === "card" ? (
          <>
            <div className="flex items-start gap-4">
              <div className="min-w-0 flex-1">
                <h2 className="text-[24px] font-semibold leading-tight">{e.title}{isSample(e.id) && <SampleTag />}</h2>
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
              {e.editable && e.ref && (
                <>
                  <button type="button" onClick={() => setStep("confirm")} className="rounded-full border px-5 py-3 text-[17px]" style={{ borderColor: theme.line, color: theme.night ? "#f3b48c" : "#8a3b12" }}>Delete</button>
                  {onEdit && <button type="button" onClick={onEdit} className="rounded-full border px-5 py-3 text-[17px]" style={{ borderColor: theme.line }}>Edit</button>}
                </>
              )}
              <button type="button" onClick={onClose} className="rounded-full px-6 py-3 text-[17px] font-semibold text-white" style={{ background: "#2f6b3a" }}>Close</button>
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
