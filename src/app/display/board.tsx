"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { DisplayData, DisplayMember, DisplayPin, DisplayTodo } from "@/lib/household";
import type { Theme } from "./counter";

const SERIF: CSSProperties = { fontFamily: 'Georgia, "Times New Roman", serif' };
const HAND: CSSProperties = { fontFamily: 'var(--font-hand), "Bradley Hand", "Marker Felt", cursive' };
const CARDS_PER_PAGE = 2;
// Lines a sticky holds; ticked lines give way first when it's full.
const LINES = 6;
const HOLD_MS = 1400;
const VANISH_MS = 650;
const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export type Ticks = Record<string, string | null>;

const dayIn = (iso: string, tz: string) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(iso));
const between = (a: string, b: string) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86_400_000);
const short = (day: string) => {
  const d = new Date(`${day}T12:00:00Z`);
  return `${DOW[d.getUTCDay()]}, ${MON[d.getUTCMonth()]} ${d.getUTCDate()}`;
};

// Cards still up today, newest first.
export function boardPins(pins: DisplayPin[], today: string): DisplayPin[] {
  return pins
    .filter((p) => !p.show_until || p.show_until >= today)
    .sort((a, b) => Date.parse(b.pinned_at) - Date.parse(a.pinned_at));
}

// Which lines a sticky shows: open ones in order (up to LINES), then the most
// recently ticked ones while there's room. Lines ticked before today are gone.
export function stickyLines(items: DisplayTodo[], ticks: Ticks, today: string, tz: string): { show: string[]; more: number } {
  const doneAt = (t: DisplayTodo) => (t.id in ticks ? ticks[t.id] : t.done_at);
  const live = items.filter((t) => {
    const d = doneAt(t);
    return !d || dayIn(d, tz) >= today;
  });
  const open = live.filter((t) => !doneAt(t));
  const done = live.filter((t) => doneAt(t)).sort((a, b) => Date.parse(doneAt(b)!) - Date.parse(doneAt(a)!));
  const keep = new Set([...open.slice(0, LINES), ...done.slice(0, Math.max(0, LINES - open.length))].map((t) => t.id));
  return { show: live.filter((t) => keep.has(t.id)).map((t) => t.id), more: Math.max(0, open.length - LINES) };
}

function colors(data: DisplayData, theme: Theme, memberId: string | null) {
  const people = data.members;
  const i = memberId ? people.findIndex((m) => m.id === memberId) : -1;
  const member = i >= 0 ? people[i] : null;
  // Cards for everyone use the Family (neutral) colours.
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

function PinHead({ color, theme }: { color: string; theme: Theme }) {
  return (
    <span
      className="absolute left-1/2 top-0 z-20 h-4 w-4 -translate-x-1/2 rounded-full"
      style={{ background: `radial-gradient(circle at 35% 35%, ${theme.night ? "#ffffff55" : "#ffffffaa"}, ${color} 60%)`, boxShadow: theme.night ? "0 2px 3px #000a" : "0 2px 3px #3c28144d" }}
      aria-hidden
    />
  );
}

function Card({ data, pin, tilt, today, tz, theme }: { data: DisplayData; pin: DisplayPin; tilt: number; today: string; tz: string; theme: Theme }) {
  const { bg, fg, name } = colors(data, theme, pin.member_id);
  return (
    <div className="relative min-h-0 min-w-0 pt-2" style={{ transform: `rotate(${tilt}deg)` }}>
      <PinHead color={fg} theme={theme} />
      <article
        className="flex h-full flex-col overflow-hidden rounded-xl border"
        style={{
          background: theme.night ? theme.panel : "#fffdf8",
          borderColor: theme.line,
          borderTop: `6px solid ${fg}`,
          color: theme.night ? fg : theme.ink,
          boxShadow: theme.night ? "0 6px 14px #0008" : "0 6px 14px #3c281438",
        }}
      >
        {pin.image_url && (
          // Later: cleaned-up photos of real cards from GVAS, so no Next image config.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={pin.image_url} alt={pin.title} className="h-[45%] w-full shrink-0 object-cover" />
        )}
        <div className="flex min-h-0 flex-1 flex-col p-3 min-[1100px]:p-3.5">
          <span className="self-end rounded-full px-2 py-0.5 text-[12px] font-semibold min-[1100px]:text-[13px]" style={{ background: bg, color: fg }}>{name}</span>
          <h3 className="mt-1 line-clamp-2 text-[18px] font-bold leading-tight min-[1100px]:text-[20px]" style={SERIF}>{pin.title}</h3>
          {pin.text && (
            <p className="mt-1 line-clamp-3 text-[14px] leading-snug min-[1100px]:text-[15px]" style={{ opacity: 0.85 }}>{pin.text}</p>
          )}
          <p className="mt-auto pt-1.5 text-[12px] min-[1100px]:text-[13px]" style={{ color: theme.muted }}>{metaLine(pin, today, tz)}</p>
        </div>
      </article>
    </div>
  );
}

// A paper sticky: lifted corners (two angled shadows behind it), a folded-up
// bottom-right corner, and handwritten lines that can be ticked. Ticked lines
// stay, struck through, until the day ends or the sticky needs the room; then
// they fade out and close up.
function Sticky({ person, slot, items, ticks, onTick, today, tz, theme, tilt }: {
  person: DisplayMember; slot: number; items: DisplayTodo[]; ticks: Ticks; onTick: (id: string, on: boolean) => void;
  today: string; tz: string; theme: Theme; tilt: number;
}) {
  const [paper, ink] = theme.cards[slot];
  const { show, more } = stickyLines(items, ticks, today, tz);
  const key = show.join(",");
  const [prevKey, setPrevKey] = useState(key);
  const [leaving, setLeaving] = useState<Record<string, "hold" | "vanish">>({});
  if (key !== prevKey) {
    // Lines that just dropped off stay a moment, then vanish.
    const before = new Set(prevKey ? prevKey.split(",") : []);
    const next: Record<string, "hold" | "vanish"> = {};
    for (const [id, phase] of Object.entries(leaving)) if (!show.includes(id)) next[id] = phase;
    for (const id of before) if (!show.includes(id) && !next[id]) next[id] = "hold";
    setPrevKey(key);
    setLeaving(next);
  }
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  useEffect(() => {
    const map = timers.current;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    for (const [id, phase] of Object.entries(leaving)) {
      const tag = `${id}:${phase}`;
      if (map.has(tag)) continue;
      map.set(tag, setTimeout(() => {
        map.delete(tag);
        setLeaving((l) => {
          if (l[id] !== phase) return l;
          const n = { ...l };
          if (phase === "hold" && !reduce) n[id] = "vanish";
          else delete n[id];
          return n;
        });
      }, phase === "hold" ? HOLD_MS : VANISH_MS));
    }
    for (const [tag, t] of map) {
      const [id, phase] = tag.split(":");
      if (leaving[id] !== phase) {
        clearTimeout(t);
        map.delete(tag);
      }
    }
  }, [leaving]);
  useEffect(() => {
    const map = timers.current;
    return () => map.forEach(clearTimeout);
  }, []);

  const lines = items.filter((t) => show.includes(t.id) || leaving[t.id]);
  const night = theme.night;
  const penInk = night ? ink : "#26232b";
  return (
    <div className="relative row-span-2 min-h-0 min-w-0 pt-2" style={{ transform: `rotate(${tilt}deg)` }}>
      {/* Lifted-corner shadows behind the paper. */}
      <span className="absolute bottom-3 left-3 h-1/5 w-2/5" style={{ transform: "rotate(-4deg) skewX(-6deg)", boxShadow: `0 16px 14px ${night ? "#000c" : "#3c281466"}` }} aria-hidden />
      <span className="absolute bottom-3 right-3 h-1/5 w-2/5" style={{ transform: "rotate(5deg) skewX(8deg)", boxShadow: `0 18px 14px ${night ? "#000d" : "#3c281473"}` }} aria-hidden />
      <PinHead color={ink} theme={theme} />
      <section
        className="relative flex h-full flex-col px-5 pb-6 pt-5 min-[1100px]:px-6"
        style={{
          background: `linear-gradient(174deg, ${night ? "#ffffff10" : "#ffffff59"} 0%, #ffffff00 40%, ${night ? "#00000040" : "#0000000f"} 100%), ${paper}`,
          clipPath: "polygon(0 0, 100% 0, 100% calc(100% - 34px), calc(100% - 34px) 100%, 0 100%)",
          boxShadow: `inset 0 1px 0 ${night ? "#ffffff14" : "#ffffff80"}`,
          color: penInk,
          ...HAND,
        }}
        aria-label={`${person.name}'s sticky`}
      >
        <h3 className="text-[40px] font-bold leading-none min-[1100px]:text-[44px]" style={{ color: ink }}>{person.name}</h3>
        <ul className="mt-2 flex min-h-0 flex-1 flex-col">
          {lines.map((t) => {
            const on = !!(t.id in ticks ? ticks[t.id] : t.done_at);
            const phase = leaving[t.id];
            return (
              <li key={t.id} className={phase === "vanish" ? "sticky-vanish" : undefined} style={{ animationDuration: `${VANISH_MS}ms` }}>
                <button
                  type="button"
                  aria-pressed={on}
                  disabled={!!phase}
                  onClick={() => onTick(t.id, !on)}
                  className="flex min-h-11 w-full items-start gap-3 py-1 text-left"
                >
                  <span className="relative mt-1.5 h-[26px] w-[26px] shrink-0 rounded-[5px] border-[2.5px]" style={{ borderColor: penInk, opacity: 0.85 }}>
                    {on && <span className="absolute -left-0.5 -top-3 text-[34px] font-bold leading-none" style={{ color: ink }} aria-hidden>✓</span>}
                  </span>
                  <span
                    className="line-clamp-2 min-w-0 flex-1 text-[29px] font-semibold leading-[1.05] min-[1100px]:text-[32px]"
                    style={on ? { textDecorationLine: "line-through", textDecorationThickness: 3, textDecorationColor: ink, opacity: 0.6 } : undefined}
                  >
                    {t.text}
                  </span>
                </button>
              </li>
            );
          })}
          {lines.length === 0 && <li className="mt-2 text-[28px] opacity-70">All done!</li>}
        </ul>
        {more > 0 && <p className="text-[24px] font-semibold opacity-75">+{more} more</p>}
      </section>
      {/* The folded-up corner. */}
      <span
        className="absolute bottom-0 right-0 h-[34px] w-[34px]"
        style={{
          background: `linear-gradient(to top left, transparent 50%, ${night ? "#00000059" : "#00000024"} 50%, #00000000 85%), linear-gradient(to top left, transparent 50%, ${paper} 50%)`,
          filter: `drop-shadow(-2px -2px 2px ${night ? "#0008" : "#3c281433"})`,
        }}
        aria-hidden
      />
    </div>
  );
}

export function Board({ data, pins, todos, ticks, onTick, today, tz, theme }: {
  data: DisplayData; pins: DisplayPin[]; todos: DisplayTodo[]; ticks: Ticks; onTick: (id: string, on: boolean) => void;
  today: string; tz: string; theme: Theme;
}) {
  const [page, setPage] = useState(0);
  const cards = boardPins(pins, today);
  const pages = Math.max(1, Math.ceil(cards.length / CARDS_PER_PAGE));
  const current = Math.min(page, pages - 1);
  const slice = cards.slice(current * CARDS_PER_PAGE, current * CARDS_PER_PAGE + CARDS_PER_PAGE);
  const people = data.members.filter((m) => !m.is_group && todos.some((t) => t.member_id === m.id));
  const cork: CSSProperties = theme.night
    ? { background: "radial-gradient(#ffffff0d 1px, transparent 1.6px) 0 0 / 9px 9px, #26211b", borderColor: "#3a3127" }
    : {
        background: "radial-gradient(#7a50281f 1px, transparent 1.6px) 0 0 / 9px 9px, radial-gradient(#ffffff2e 1px, transparent 1.6px) 4px 5px / 11px 11px, #d9c29c",
        borderColor: "#c4a77b",
      };
  return (
    <>
      <div className="mb-2 flex items-center justify-between gap-3">
        <h2 className="text-[22px] font-bold min-[1100px]:text-[26px]" style={SERIF}>Cork board</h2>
        <p className="flex-1 text-center text-[13px] min-[1100px]:text-[14px]" style={{ color: theme.muted }}>Tap a line to tick it. Ticked lines go at midnight.</p>
        <div className="flex items-center gap-2">
          {pages > 1 && (
            <>
              <span className="text-[14px]" style={{ color: theme.muted }}>Cards {current + 1} of {pages}</span>
              {[["Back", -1], ["Next", 1]].map(([label, n]) => {
                const to = current + (n as number);
                return (
                  <button
                    key={label}
                    type="button"
                    disabled={to < 0 || to >= pages}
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
      <div
        className="grid min-h-0 flex-1 gap-x-5 gap-y-4 rounded-2xl border-[6px] p-4 min-[1100px]:gap-x-6 min-[1100px]:p-5"
        style={{ ...cork, gridTemplateColumns: `${people.map(() => "minmax(0,1.15fr)").join(" ")} minmax(0,0.9fr)`, gridTemplateRows: "repeat(2, minmax(0, 1fr))" }}
      >
        {people.map((p, n) => (
          <Sticky
            key={p.id}
            person={p}
            slot={Math.min(data.members.indexOf(p), theme.cards.length - 1)}
            items={todos.filter((t) => t.member_id === p.id)}
            ticks={ticks}
            onTick={onTick}
            today={today}
            tz={tz}
            theme={theme}
            tilt={n % 2 ? 0.9 : -1.1}
          />
        ))}
        {slice.map((pin, n) => (
          <div key={pin.id} className="min-h-0" style={{ gridColumn: people.length + 1 }}>
            <Card data={data} pin={pin} tilt={n % 2 ? -1.3 : 1.2} today={today} tz={tz} theme={theme} />
          </div>
        ))}
        {people.length === 0 && slice.length === 0 && (
          <p className="row-span-2 flex items-center justify-center text-[18px]" style={{ color: theme.night ? theme.muted : "#5a4630" }}>Nothing pinned right now.</p>
        )}
      </div>
    </>
  );
}
