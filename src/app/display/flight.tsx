import type { Theme } from "./counter";
import { CloseX } from "./close-x";

const Plane = () => (
  <svg aria-hidden viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z" />
  </svg>
);

// Shown beside Timer only on a day Cam is working.
export function FlightButton({ theme, onOpen }: { theme: Theme; onOpen: () => void }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label="Cam's flight"
      className="flex h-11 w-11 items-center justify-center rounded-full border"
      style={{ borderColor: theme.line, background: theme.panel, color: theme.ink }}
    >
      <Plane />
    </button>
  );
}

export function FlightPanel({ theme, onClose }: { theme: Theme; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-[75] flex items-center justify-center bg-black/40 p-4" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-label="Cam's flight" className="w-[min(560px,94vw)] rounded-2xl border p-5 shadow-2xl" style={{ background: theme.panel, borderColor: theme.line, color: theme.ink }}>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-[22px] font-bold">Cam&apos;s flight</h2>
          <CloseX onClose={onClose} className="" style={{ background: theme.panel, borderColor: theme.line, color: theme.ink }} />
        </div>
        <p className="text-[17px]">No flight yet today.</p>
        <p className="mt-1 text-[15px]" style={{ color: theme.muted }}>
          When Cam&apos;s flight is known, its route, height, speed and time left will show here.
        </p>
      </div>
    </div>
  );
}
