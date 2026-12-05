"use client";

import { useState, type CSSProperties } from "react";
import type { DisplayChore, DisplayData, DisplayPin } from "@/lib/household";
import type { Theme } from "./counter";

const SERIF: CSSProperties = { fontFamily: 'Georgia, "Times New Roman", serif' };
const PAGE = 6;
const TILT = [-1.4, 1.1, -0.5, 1.6, -1, 0.7];
const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const dayIn = (iso: string, tz: string) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(iso));
const between = (a: string, b: string) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86_400_000);
const short = (day: string) => {
  const d = new Date(`${day}T12:00:00Z`);
  return `${DOW[d.getUTCDay()]}, ${MON[d.getUTCMonth()]} ${d.getUTCDate()}`;
};

// Pins still up today, newest first.
export function boardPins(pins: DisplayPin[], today: string): DisplayPin[] {
  return pins
    .filter((p) => !p.show_until || p.show_until >= today)
    .sort((a, b) => Date.parse(b.pinned_at) - Date.parse(a.pinned_at));
}

function colors(data: DisplayData, theme: Theme, memberId: string | null) {
  const people = data.members;
  const i = memberId ? people.findIndex((m) => m.id === memberId) : -1;
  const member = i >= 0 ? people[i] : null;
  // Pins for everyone use the Family (neutral) colours.
  const slot = member && !member.is_group ? Math.min(i, theme.cards.length - 1) : theme.cards.length - 1;
  return { bg: theme.cards[slot][0], fg: theme.cards[slot][1], name: member && !member.is_group ? member.name : "Everyone" };
}

function metaLine(pin: DisplayPin, today: string, tz: string) {
  const ago = between(dayIn(pin.pinned_at, tz), today);
  const pinned = ago <= 0 ? "Pinned today" : ago === 1 ? "Pinned yesterday" : `Pinned ${short(dayIn(pin.pinned_at, tz)).slice(0, 3)}`;
  if (!pin.show_until) return pinned;
  const left = between(today, pin.show_until);
  const until = left <= 0 ? "until tonight" : left === 1 ? "until tomorrow" : `until ${short(pin.show_until)}`;
  return `${pinned}, ${until}`;
}

function Pin({ data, pin, n, today, tz, theme }: { data: DisplayData; pin: DisplayPin; n: number; today: string; tz: string; theme: Theme }) {
  const { bg, fg, name } = colors(data, theme, pin.member_id);
  const card = pin.kind === "card";
  const paper = card ? (theme.night ? theme.panel : "#fffdf8") : bg;
  return (
    <div className="relative min-h-0 min-w-0 pt-2" style={{ transform: `rotate(${TILT[n % TILT.length]}deg)` }}>
      <span
        className="absolute left-1/2 top-0 z-10 h-4 w-4 -translate-x-1/2 rounded-full"
        style={{ background: `radial-gradient(circle at 35% 35%, ${theme.night ? "#ffffff55" : "#ffffffaa"}, ${fg} 60%)`, boxShadow: theme.night ? "0 2px 3px #000a" : "0 2px 3px #3c28144d" }}
        aria-hidden
      />
      <article
        className={`flex h-full flex-col overflow-hidden ${card ? "rounded-xl border" : "rounded-lg"}`}
        style={{
          background: paper,
          borderColor: theme.line,
          borderTop: card ? `6px solid ${fg}` : undefined,
          color: theme.night ? fg : theme.ink,
          boxShadow: theme.night ? "0 6px 14px #0008" : "0 6px 14px #3c281438",
        }}
      >
        {pin.image_url && (
          // Later: cleaned-up photos of real cards from GVAS, so no Next image config.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={pin.image_url} alt={pin.title} className="h-[45%] w-full shrink-0 object-cover" />
        )}
        <div className="flex min-h-0 flex-1 flex-col p-3 pt-3.5 min-[1100px]:p-4">
          <div className="flex items-center justify-between gap-2 text-[12px] font-semibold min-[1100px]:text-[13px]">
            <span className="tracking-wide" style={{ color: theme.night ? theme.muted : fg }}>{card ? "CARD" : "NOTE"}</span>
            <span className="shrink-0 rounded-full px-2 py-0.5" style={card ? { background: bg, color: fg } : { background: theme.night ? "#ffffff14" : "#ffffff99", color: fg }}>
              {name}
            </span>
          </div>
          <h3 className={`mt-1.5 line-clamp-2 font-bold leading-tight ${card ? "text-[18px] min-[1100px]:text-[20px]" : "text-[17px] min-[1100px]:text-[19px]"}`} style={card ? SERIF : undefined}>
            {pin.title}
          </h3>
          {pin.text && (
            <p className="mt-1.5 line-clamp-4 text-[14px] leading-snug min-[1100px]:text-[15px]" style={{ color: theme.night ? fg : theme.ink, opacity: 0.85 }}>
              {pin.text}
            </p>
          )}
          <p className="mt-auto pt-2 text-[12px] min-[1100px]:text-[13px]" style={{ color: theme.night ? theme.muted : card ? theme.muted : fg }}>
            {metaLine(pin, today, tz)}
          </p>
        </div>
      </article>
    </div>
  );
}

export function Board({ data, pins, today, tz, theme }: { data: DisplayData; pins: DisplayPin[]; today: string; tz: string; theme: Theme }) {
  const [page, setPage] = useState(0);
  const shown = boardPins(pins, today);
  const pages = Math.max(1, Math.ceil(shown.length / PAGE));
  const current = Math.min(page, pages - 1);
  const slice = shown.slice(current * PAGE, current * PAGE + PAGE);
  const cork: CSSProperties = theme.night
    ? { background: "radial-gradient(#ffffff0d 1px, transparent 1.6px) 0 0 / 9px 9px, #26211b", borderColor: "#3a3127" }
    : {
        background: "radial-gradient(#7a50281f 1px, transparent 1.6px) 0 0 / 9px 9px, radial-gradient(#ffffff2e 1px, transparent 1.6px) 4px 5px / 11px 11px, #d9c29c",
        borderColor: "#c4a77b",
      };
  const people = data.members.filter((m) => !m.is_group);
  return (
    <>
      <div className="mb-2 flex items-center justify-between gap-3">
        <h2 className="text-[22px] font-bold min-[1100px]:text-[26px]" style={SERIF}>Cork board</h2>
        <div className="flex flex-1 flex-wrap justify-center gap-x-3 gap-y-0.5 text-[12px] min-[1100px]:gap-x-4 min-[1100px]:text-[13px]" style={{ color: theme.muted }}>
          {[...people.map((m) => m.id), null].map((id) => {
            const c = colors(data, theme, id);
            return (
              <span key={id ?? "everyone"} className="flex items-center gap-1.5">
                <span className="h-3 w-3 rounded-full" style={{ background: c.fg }} />
                {c.name}
              </span>
            );
          })}
        </div>
        <div className="flex items-center gap-2">
          {pages > 1 && (
            <>
              <span className="text-[14px]" style={{ color: theme.muted }}>{current + 1} of {pages}</span>
              {[["Back", -1], ["Next", 1]].map(([label, n]) => {
                const to = current + (n as number);
                const off = to < 0 || to >= pages;
                return (
                  <button
                    key={label}
                    type="button"
                    disabled={off}
                    onClick={() => setPage(to)}
                    className="rounded-xl border px-3.5 py-1.5 text-[15px] disabled:opacity-40 min-[1100px]:px-4 min-[1100px]:py-2 min-[1100px]:text-[16px]"
                    style={{ borderColor: theme.line, background: theme.panel }}
                  >
                    {label}
                  </button>
                );
              })}
            </>
          )}
        </div>
      </div>
      <div className="grid min-h-0 flex-1 grid-cols-3 grid-rows-2 gap-x-5 gap-y-4 rounded-2xl border-[6px] p-4 min-[1100px]:gap-x-6 min-[1100px]:gap-y-5 min-[1100px]:p-5" style={cork}>
        {slice.length === 0 ? (
          <p className="col-span-3 row-span-2 flex items-center justify-center text-[18px]" style={{ color: theme.night ? theme.muted : "#5a4630" }}>
            Nothing pinned right now.
          </p>
        ) : (
          slice.map((pin, n) => <Pin key={pin.id} data={data} pin={pin} n={n} today={today} tz={tz} theme={theme} />)
        )}
      </div>
    </>
  );
}

// Ticks live on this screen only (the display is read-only to GVAS); the
// screen keeps them per day so they survive switching views.
export function Chores({ data, chores, theme, ticked, onTick }: { data: DisplayData; chores: DisplayChore[]; theme: Theme; ticked: Record<string, boolean>; onTick: (id: string, on: boolean) => void }) {
  const done = chores.filter((c) => ticked[c.id] ?? c.done).length;
  return (
    <div className="rounded-2xl border p-4" style={{ background: theme.panel, borderColor: theme.line }}>
      <h2 className="text-[20px] font-bold min-[1100px]:text-[22px]" style={SERIF}>Chores tonight</h2>
      <div className="mt-3 flex flex-col gap-2">
        {chores.length === 0 && <p style={{ color: theme.muted }}>No chores tonight.</p>}
        {chores.map((c) => {
          const { bg, fg, name } = colors(data, theme, c.member_id);
          const on = ticked[c.id] ?? c.done;
          return (
            <button
              key={c.id}
              type="button"
              aria-pressed={on}
              onClick={() => onTick(c.id, !on)}
              className="flex min-h-11 items-center gap-2.5 rounded-xl border px-2.5 py-2 text-left"
              style={{ borderColor: theme.line }}
            >
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border-2 text-[14px] font-bold" style={{ borderColor: fg, background: on ? fg : "transparent", color: theme.night ? theme.bg : "#fff" }}>
                {on ? "✓" : ""}
              </span>
              <span className={`min-w-0 flex-1 text-[15px] leading-tight min-[1100px]:text-[16px] ${on ? "line-through" : ""}`} style={on ? { color: theme.muted } : undefined}>
                {c.title}
              </span>
              <span className="shrink-0 rounded-full px-2 py-0.5 text-[12px] font-semibold" style={{ background: bg, color: fg }}>{name}</span>
            </button>
          );
        })}
      </div>
      {chores.length > 0 && <p className="mt-2 text-[13px]" style={{ color: theme.muted }}>{done} of {chores.length} done</p>}
    </div>
  );
}
