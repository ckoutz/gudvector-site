// What the Add form does with a typed draft. Anything typed is kept: a tap on
// the calendar behind the form, a tap outside it, or a quiet minute never
// wipes it. Only Cancel, the ✕ or a save clears it.
export type Draft = { title: string; location: string; notes: string; editing: boolean };

export const typed = (d: Draft) => d.editing || !!(d.title.trim() || d.location.trim() || d.notes.trim());

// A tap on an empty spot (or the + button) while the form is open.
export const onAsk = (open: boolean, d: Draft): "start" | "keep" => (open && typed(d) ? "keep" : "start");

// A tap outside the form.
export const onOutsideTap = (d: Draft): "close" | "keep" => (typed(d) ? "keep" : "close");

// An untouched empty form closes after a minute (stray touches on a wall
// screen); a typed one waits much longer.
export const idleCloseMs = (d: Draft) => (typed(d) ? 15 * 60_000 : 60_000);

export const KEPT_NOTE = "Your event is still here. Save it, or Cancel to start a new one.";
