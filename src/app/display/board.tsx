"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { DisplayChore, DisplayData, DisplayMember, DisplayPin } from "@/lib/household";
import type { Theme } from "./counter";

const SERIF: CSSProperties = { fontFamily: 'Georgia, "Times New Roman", serif' };
const HAND: CSSProperties = { fontFamily: 'var(--font-hand), "Bradley Hand", "Marker Felt", cursive' };
const CARDS_PER_PAGE = 2;
// Lines per sticky; more go on the next sticky in that person's pile.
const LINES = 6;
const VANISH_MS = 650;
// How far each sticky behind sits from the one in front (the strip you tap).
const PILE_X = 12;
const PILE_Y = 30;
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

// Lines still on a person's pile: open ones, and ones crossed off today
// (household zone). The rest vanished at midnight after done_at.
export function liveChores(items: DisplayChore[], ticks: Ticks, today: string, tz: string): DisplayChore[] {
  return items.filter((t) => {
    const d = t.id in ticks ? ticks[t.id] : t.done_at;
    return !d || dayIn(d, tz) >= today;
  });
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
// bottom-right corner, and handwritten lines that can be crossed off.
function Sticky({ person, slot, lines, leaving, ticks, onTick, theme, label, depth, back, onRaise }: {
  person: DisplayMember; slot: number; lines: DisplayChore[]; leaving: Record<string, true>; ticks: Ticks;
  onTick: (id: string, done: boolean) => void; theme: Theme; label: string | null; depth: number; back: boolean; onRaise: () => void;
}) {
  const [paper, ink] = theme.cards[slot];
  const night = theme.night;
  const penInk = night ? ink : "#26232b";
  return (
    <>
      <span className="absolute bottom-3 left-3 h-1/5 w-2/5" style={{ transform: "rotate(-4deg) skewX(-6deg)", boxShadow: `0 16px 14px ${night ? "#000c" : "#3c281466"}` }} aria-hidden />
      <span className="absolute bottom-3 right-3 h-1/5 w-2/5" style={{ transform: "rotate(5deg) skewX(8deg)", boxShadow: `0 18px 14px ${night ? "#000d" : "#3c281473"}` }} aria-hidden />
      {depth === 0 && <PinHead color={ink} theme={theme} />}
      <section
        className="relative flex h-full flex-col px-5 pb-5 pt-4 min-[1100px]:px-6"
        style={{
          // Stickies further back in the pile sit a little in shadow.
          background: `linear-gradient(${night ? "#00000038" : "#0000000d"}, ${night ? "#00000038" : "#0000000d"}) 0 0 / 100% ${depth > 0 ? "100%" : "0"} no-repeat, linear-gradient(174deg, ${night ? "#ffffff10" : "#ffffff59"} 0%, #ffffff00 40%, ${night ? "#00000040" : "#0000000f"} 100%), ${paper}`,
          clipPath: "polygon(0 0, 100% 0, 100% calc(100% - 34px), calc(100% - 34px) 100%, 0 100%)",
          boxShadow: `inset 0 1px 0 ${night ? "#ffffff14" : "#ffffff80"}`,
          color: penInk,
          ...HAND,
        }}
        aria-label={`${person.name}'s sticky${label ? `, ${label}` : ""}`}
        inert={back}
      >
        <h3 className="flex items-baseline justify-between gap-2 leading-none" style={{ color: ink }}>
          <span className="text-[38px] font-bold min-[1100px]:text-[42px]">{person.name}</span>
          {label && <span className="text-[22px] font-semibold opacity-80">{label}</span>}
        </h3>
        <ul className="mt-1.5 flex min-h-0 flex-1 flex-col">
          {lines.map((t) => {
            const on = !!(t.id in ticks ? ticks[t.id] : t.done_at);
            const going = !!leaving[t.id];
            return (
              <li key={t.id} className={going ? "sticky-vanish" : undefined} style={going ? { animationDuration: `${VANISH_MS}ms` } : undefined}>
                <button
                  type="button"
                  aria-pressed={on}
                  disabled={going}
                  onClick={() => onTick(t.id, !on)}
                  className="flex min-h-11 w-full items-start gap-3 py-1 text-left"
                >
                  <span className="relative mt-1.5 h-[26px] w-[26px] shrink-0 rounded-[5px] border-[2.5px]" style={{ borderColor: penInk, opacity: 0.85 }}>
                    {on && <span className="absolute -left-0.5 -top-3 text-[34px] font-bold leading-none" style={{ color: ink }} aria-hidden>✓</span>}
                  </span>
                  <span
                    className="line-clamp-2 min-w-0 flex-1 text-[28px] font-semibold leading-[1.05] min-[1100px]:text-[31px]"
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
      {back && <button type="button" className="absolute inset-0 z-10" aria-label={`Show ${person.name}'s sticky ${label}`} onClick={onRaise} />}
    </>
  );
}

// A person's pile of stickies, LINES lines each, offset like a real stack.
// Tapping a sticky behind brings it to the front. Crossed-off lines stay
// until the household's midnight after done_at, then fade out and close up.
function Pile({ person, slot, items, ticks, onTick, today, tz, theme, tilt }: {
  person: DisplayMember; slot: number; items: DisplayChore[]; ticks: Ticks; onTick: (id: string, done: boolean) => void;
  today: string; tz: string; theme: Theme; tilt: number;
}) {
  const live = liveChores(items, ticks, today, tz).map((t) => t.id);
  const key = live.join(",");
  const [prevKey, setPrevKey] = useState(key);
  const [leaving, setLeaving] = useState<Record<string, true>>({});
  const [front, setFront] = useState(0);
  if (key !== prevKey) {
    const next: Record<string, true> = {};
    for (const id of [...Object.keys(leaving), ...(prevKey ? prevKey.split(",") : [])]) if (!live.includes(id)) next[id] = true;
    setPrevKey(key);
    setLeaving(next);
  }
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  useEffect(() => {
    const map = timers.current;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    for (const id of Object.keys(leaving)) {
      if (map.has(id)) continue;
      map.set(id, setTimeout(() => {
        map.delete(id);
        setLeaving((l) => {
          const n = { ...l };
          delete n[id];
          return n;
        });
      }, reduce ? 0 : VANISH_MS));
    }
    for (const [id, t] of map) {
      if (!leaving[id]) {
        clearTimeout(t);
        map.delete(id);
      }
    }
  }, [leaving]);
  useEffect(() => {
    const map = timers.current;
    return () => map.forEach(clearTimeout);
  }, []);

  const lines = items.filter((t) => live.includes(t.id) || leaving[t.id]);
  const pages: DisplayChore[][] = [];
  for (let i = 0; i < Math.max(1, lines.length); i += LINES) pages.push(lines.slice(i, i + LINES));
  const n = pages.length;
  const top = Math.min(front, n - 1);
  return (
    <div className="relative row-span-2 min-h-0 min-w-0">
      {pages.map((chunk, i) => {
        const depth = (i - top + n) % n;
        return (
          <div
            key={i}
            className="absolute left-0 top-2"
            style={{
              width: `calc(100% - ${(n - 1) * PILE_X}px)`,
              height: `calc(100% - 8px - ${(n - 1) * PILE_Y}px)`,
              transform: `translate(${depth * PILE_X}px, ${depth * PILE_Y}px) rotate(${tilt + (depth % 2 ? 1.8 : -0.6 * depth)}deg)`,
              zIndex: n - depth,
              transition: "transform 300ms ease",
            }}
          >
            <Sticky
              person={person}
              slot={slot}
              lines={chunk}
              leaving={leaving}
              ticks={ticks}
              onTick={onTick}
              theme={theme}
              label={n > 1 ? `${i + 1} of ${n}` : null}
              depth={depth}
              back={depth > 0}
              onRaise={() => setFront(i)}
            />
          </div>
        );
      })}
    </div>
  );
}

export function Board({ data, pins, chores, ticks, onTick, saveFailed, today, tz, theme }: {
  data: DisplayData; pins: DisplayPin[]; chores: DisplayChore[]; ticks: Ticks; onTick: (id: string, done: boolean) => void;
  saveFailed: boolean; today: string; tz: string; theme: Theme;
}) {
  const [page, setPage] = useState(0);
  const cards = boardPins(pins, today);
  const pages = Math.max(1, Math.ceil(cards.length / CARDS_PER_PAGE));
  const current = Math.min(page, pages - 1);
  const slice = cards.slice(current * CARDS_PER_PAGE, current * CARDS_PER_PAGE + CARDS_PER_PAGE);
  // Chores whose person is null or no longer a member match no pile, so they don't show.
  const people = data.members.filter((m) => !m.is_group && chores.some((t) => t.member_id === m.id));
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
        {saveFailed ? (
          <p role="status" className="rounded-full px-3 py-1 text-[14px] font-semibold min-[1100px]:text-[15px]" style={{ background: theme.night ? "#4a2a1c" : "#f6dcc8", color: theme.night ? "#f3b48c" : "#8a3b12" }}>
            Couldn&apos;t save, try again
          </p>
        ) : (
          <p className="flex-1 text-center text-[13px] min-[1100px]:text-[14px]" style={{ color: theme.muted }}>Tap a line to cross it off. Crossed-off lines go at midnight.</p>
        )}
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
          <Pile
            key={p.id}
            person={p}
            slot={Math.min(data.members.indexOf(p), theme.cards.length - 1)}
            items={chores.filter((t) => t.member_id === p.id)}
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
