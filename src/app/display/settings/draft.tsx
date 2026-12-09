"use client";

import { CloseX } from "../close-x";
import { useEffect, useRef, useState } from "react";
import type { Preview } from "../counter";

// With scripts, Settings becomes one draft: choices preview at once in a small
// copy of the screen, any Save saves every changed section, and leaving with
// unsaved changes asks first. Without scripts each form still saves on its own.

const SAVED = new Set(["Saved.", "Colour saved.", "Status tag added.", "Status tag saved.", "Saved (sample screen).", "Saved your house."]);
const SCALE = 0.42;
const forms = () => [...document.querySelectorAll<HTMLFormElement>("form[data-setting]")];
const snap = (f: HTMLFormElement) => new URLSearchParams(new FormData(f) as unknown as Record<string, string>).toString();
const changed = (start: Map<HTMLFormElement, string>) => forms().filter((f) => start.get(f) !== snap(f));
const str = (v: FormDataEntryValue | null) => (typeof v === "string" ? v : "");

function draft(): Preview {
  const p: Preview = { colors: {}, tags: {} };
  for (const f of forms()) {
    const d = new FormData(f);
    const kind = d.get("do");
    if (kind === "values" && d.has("night")) {
      p.text = str(d.get("text")) as Preview["text"];
      p.night = str(d.get("night")) as Preview["night"];
      p.night_from = str(d.get("night_from")) || undefined;
      p.night_to = str(d.get("night_to")) || undefined;
      p.dim = d.get("dim") === "on";
    } else if (kind === "color" && d.get("color")) p.colors[str(d.get("member_id"))] = str(d.get("color"));
    else if (kind === "tag" && d.get("color")) p.tags[str(d.get("id"))] = str(d.get("color"));
  }
  return p;
}

async function saveAll(start: Map<HTMLFormElement, string>, also?: HTMLFormElement): Promise<string | { error: string }> {
  const list = changed(start);
  if (also && !list.includes(also)) list.push(also);
  const bad = list.find((f) => !f.checkValidity());
  if (bad) {
    bad.reportValidity();
    return { error: "Fill in the highlighted box first." };
  }
  let note = "Saved.";
  // Hold the controls while saving, so nothing is typed that this save would skip.
  const page = document.querySelector("main");
  if (page) page.inert = true;
  try {
    for (const f of list) {
      const sent = snap(f);
      const res = await fetch(f.action, { method: "POST", body: new FormData(f) });
      const got = new URL(res.url).searchParams.get("note") ?? "";
      if (!SAVED.has(got)) return { error: got || "That didn't save." };
      start.set(f, sent);
      note = got;
    }
  } catch {
    return { error: "That didn't save. Check the Wi-Fi and try again." };
  } finally {
    if (page) page.inert = false;
  }
  return list.length > 1 ? "Saved." : note;
}

export function DraftGuard() {
  const start = useRef(new Map<HTMLFormElement, string>());
  const frame = useRef<HTMLIFrameElement>(null);
  // Where Done (or a form that reloads Settings) goes once saved or discarded.
  const [leaving, setLeaving] = useState<(() => void) | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    for (const f of forms()) start.current.set(f, snap(f));
    const send = () => frame.current?.contentWindow?.postMessage({ kind: "oma-preview", values: draft() }, location.origin);
    const onReady = (e: MessageEvent) => {
      if (e.origin === location.origin && e.data?.kind === "oma-preview-ready") send();
    };
    const onClick = (e: MouseEvent) => {
      const a = e.target instanceof Element ? e.target.closest<HTMLAnchorElement>("a[data-leave]") : null;
      if (!a || !changed(start.current).length) return;
      e.preventDefault();
      setError(null);
      const href = a.href;
      setLeaving(() => () => void (window.location.href = href));
    };
    const onSubmit = (e: SubmitEvent) => {
      const f = e.target as HTMLFormElement;
      if (f.matches("form[data-leave]") && changed(start.current).length) {
        e.preventDefault();
        setError(null);
        setLeaving(() => () => f.submit());
        return;
      }
      if (!f.matches("form[data-setting]")) return;
      e.preventDefault();
      setError(null);
      // Back to the same page (Settings or House, with its filter) to show the note.
      const back = (note: string) => {
        const url = new URL(window.location.href);
        url.searchParams.set("note", note);
        url.hash = "";
        window.location.href = url.toString();
      };
      void saveAll(start.current, f).then((r) => (typeof r === "string" ? back(r) : setError(r.error)));
    };
    document.addEventListener("input", send);
    document.addEventListener("change", send);
    document.addEventListener("click", onClick);
    document.addEventListener("submit", onSubmit);
    addEventListener("message", onReady);
    return () => {
      document.removeEventListener("input", send);
      document.removeEventListener("change", send);
      document.removeEventListener("click", onClick);
      document.removeEventListener("submit", onSubmit);
      removeEventListener("message", onReady);
    };
  }, []);

  const save = async () => {
    setBusy(true);
    const r = await saveAll(start.current);
    if (typeof r === "string") return leaving?.();
    setError(r.error);
    setBusy(false);
  };

  const btn = "flex min-h-11 items-center rounded-xl px-5 text-[16px] font-semibold";
  return (
    <>
      <section className="rounded-2xl border border-[#e7e1d4] bg-white p-5">
        <h2 className="mb-1 text-[20px] font-semibold">Preview</h2>
        <p className="mb-3 text-[15px] text-[#6b665c]">Night mode, text size and colours show here as you pick them. They stick once you press Save.</p>
        <div className="overflow-hidden rounded-xl border border-[#e7e1d4]" style={{ width: 1024 * SCALE, height: 768 * SCALE, maxWidth: "100%" }}>
          <iframe ref={frame} src="/display" title="Preview of the counter screen" tabIndex={-1} className="pointer-events-none origin-top-left border-0" style={{ width: 1024, height: 768, transform: `scale(${SCALE})` }} />
        </div>
      </section>
      {error && !leaving && <p role="alert" className="rounded-xl bg-[#f6dcc8] px-4 py-3 text-[16px]">{error}</p>}
      {leaving && (
        <div role="dialog" aria-modal="true" aria-labelledby="save-q" className="fixed inset-0 z-[80] flex items-center justify-center bg-black/40 p-4">
          <div className="relative w-[min(460px,100%)] rounded-2xl bg-white p-5 shadow-2xl">
            <CloseX onClose={() => setLeaving(null)} label="Keep editing" />
            <h2 id="save-q" className="pr-14 text-[22px] font-semibold">Save changes?</h2>
            <p className="mt-1 text-[16px] text-[#6b665c]">Discard puts everything back the way it was.</p>
            {error && <p role="alert" className="mt-3 rounded-xl bg-[#f6dcc8] px-3 py-2 text-[16px]">{error}</p>}
            <div className="mt-4 flex flex-wrap gap-2">
              <button type="button" onClick={save} disabled={busy} className={`${btn} bg-[#2f6b3a] text-white disabled:opacity-60`}>{busy ? "Saving…" : "Save"}</button>
              <button type="button" onClick={() => leaving()} disabled={busy} className={`${btn} border border-[#e7e1d4]`}>Discard</button>
              <button type="button" onClick={() => setLeaving(null)} disabled={busy} autoFocus className={`${btn} border border-[#e7e1d4]`}>Keep editing</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
