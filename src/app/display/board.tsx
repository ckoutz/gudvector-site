"use client";

import { CloseX, RedX, xCorner } from "./close-x";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type MouseEvent, type ReactNode, type RefObject } from "react";
import { type BoardBox, type BoardSticker, type CardAction, type DisplayCard, type RemovedCard, type RemovedSticker, type DisplayChore, type DisplayData, type DisplayMember, type DisplayPin } from "@/lib/household";
import { ResizeHandle, useBoardMove } from "./board-move";
import { ALL, categoryOf, MINE, OURS_CATEGORIES, OURS_PAGE, OursTabs, ShowMore, StickerArt, stickerName, stickerTray } from "./stickers";
import { Face as CardFace, PictureCards } from "./picture-cards";
import { isSample } from "./sample-tag";
import type { Theme } from "./counter";

const SERIF: CSSProperties = { fontFamily: 'Georgia, "Times New Roman", serif' };
const HAND: CSSProperties = { fontFamily: 'var(--font-hand), "Bradley Hand", "Marker Felt", cursive' };
// Lines per sticky; more go on that person's next sticky.
const LINES = 6;
const VANISH_MS = 650;
// The board is about this much wider than tall at 1024×768 and 1180×820.
const BOARD_ASPECT = 1.45;
// Stickies and cards read best a little taller than wide.
const ITEM_ASPECT = 0.85;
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

// Columns and rows that give n stickies and cards the biggest cells, so
// everything stays on the board and shrinks only as more are added.
export function fit(n: number): { cols: number; rows: number } {
  const count = Math.max(1, n);
  let best = { cols: 1, rows: count, side: 0 };
  for (let cols = 1; cols <= count; cols++) {
    const rows = Math.ceil(count / cols);
    const side = Math.min(BOARD_ASPECT / (cols * ITEM_ASPECT), 1 / rows);
    if (side > best.side + 1e-9) best = { cols, rows, side };
  }
  return { cols: best.cols, rows: best.rows };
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

// Sizes follow the cell (container units), so a sticky or card reads the
// same whether it is small on a full board or enlarged.
const fs = (cap: number, cq: number) => `min(${cap}px, ${cq}cqmin)`;

function Card({ data, pin, tilt, today, tz, theme, big }: { data: DisplayData; pin: DisplayPin; tilt: number; today: string; tz: string; theme: Theme; big: boolean }) {
  const { bg, fg, name } = colors(data, theme, pin.member_id);
  return (
    <div className="pointer-events-none absolute inset-0 pt-2" style={{ transform: `rotate(${tilt}deg)` }}>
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
        <div className="flex min-h-0 flex-1 flex-col" style={{ padding: fs(20, 6) }}>
          <span className="self-end rounded-full px-2 py-0.5 font-semibold" style={{ background: bg, color: fg, fontSize: fs(18, 6.5) }}>{name}</span>
          <h3 className={`mt-1 font-bold leading-tight ${big ? "line-clamp-3" : "line-clamp-2"}`} style={{ ...SERIF, fontSize: fs(34, 10) }}>{pin.title}</h3>
          {pin.text && (
            <p className={`mt-1 leading-snug ${big ? "line-clamp-6" : "line-clamp-3"}`} style={{ opacity: 0.85, fontSize: fs(26, 7.5) }}>{pin.text}</p>
          )}
          <p className="mt-auto pt-1.5" style={{ color: theme.muted, fontSize: fs(19, 6.2) }}>{metaLine(pin, today, tz)}</p>
        </div>
      </article>
    </div>
  );
}

// A paper sticky: lifted corners (two angled shadows behind it), a folded-up
// bottom-right corner, and handwritten lines that can be crossed off.
// What the sticky's edit mode changed: rewritten lines, deleted lines (after a Yes), new lines.
export type StickyEdit = { renamed: [string, string][]; removed: string[]; added: string[] };

function Sticky({ person, slot, lines, leaving, ticks, onTick, theme, label, tilt, big, onClose, onAdd, onDelete, onEdit }: {
  person: DisplayMember; slot: number; lines: DisplayChore[]; leaving: Record<string, true>; ticks: Ticks;
  onTick: (id: string, done: boolean) => void; theme: Theme; label: string | null; tilt: number; big: boolean; onClose?: () => void;
  onAdd?: () => void; onDelete?: (id: string) => void; onEdit?: (edit: StickyEdit) => Promise<boolean>;
}) {
  const [confirming, setConfirming] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ key: string; id: string | null; text: string }[] | null>(null);
  const [askDrop, setAskDrop] = useState(false);
  // The lines there when editing began; only those can be deleted by it.
  const [editFrom, setEditFrom] = useState<string[]>([]);
  // Until a Done has saved, the pencil waits, so a new draft never starts from old text.
  const [saving, setSaving] = useState(false);
  const isOn = (t: DisplayChore) => !!(t.id in ticks ? ticks[t.id] : t.done_at);
  // Lines still to do on top, crossed-off ones underneath, each in its own order.
  const ordered = [...lines.filter((t) => !isOn(t)), ...lines.filter(isOn)];
  if (editing && !big) setEditing(null);
  const changes = (rows: NonNullable<typeof editing>): StickyEdit => {
    const kept = new Map(rows.filter((r) => r.id).map((r) => [r.id as string, r.text.trim().split(/\s+/).join(" ")]));
    return {
      removed: lines.filter((t) => editFrom.includes(t.id) && !kept.get(t.id)).map((t) => t.id),
      renamed: lines.flatMap((t): [string, string][] => { const text = kept.get(t.id); return text && text !== t.text ? [[t.id, text]] : []; }),
      added: rows.filter((r) => !r.id && r.text.trim()).map((r) => r.text.trim()),
    };
  };
  const finish = async () => {
    if (!editing || !onEdit) return;
    const edit = changes(editing);
    if (edit.removed.length && !askDrop) return setAskDrop(true);
    setAskDrop(false);
    setEditing(null);
    // On a failed save the screen's "couldn't save" note shows; the sticky
    // shows what really saved, so trying again never adds a line twice.
    setSaving(true);
    await onEdit(edit);
    setSaving(false);
  };
  const [paper, ink] = theme.cards[slot];
  const night = theme.night;
  const penInk = night ? ink : "#26232b";
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-0 top-2" style={{ transform: `rotate(${tilt}deg)` }}>
      <span className="absolute bottom-3 left-3 h-1/5 w-2/5" style={{ transform: "rotate(-4deg) skewX(-6deg)", boxShadow: `0 16px 14px ${night ? "#000c" : "#3c281466"}` }} aria-hidden />
      <span className="absolute bottom-3 right-3 h-1/5 w-2/5" style={{ transform: "rotate(5deg) skewX(8deg)", boxShadow: `0 18px 14px ${night ? "#000d" : "#3c281473"}` }} aria-hidden />
      <PinHead color={ink} theme={theme} />
      <section
        className="relative flex h-full flex-col"
        style={{
          padding: `${fs(18, 5)} ${fs(24, 6.5)} ${fs(20, 6)}`,
          background: `linear-gradient(174deg, ${night ? "#ffffff10" : "#ffffff59"} 0%, #ffffff00 40%, ${night ? "#00000040" : "#0000000f"} 100%), ${paper}`,
          clipPath: "polygon(0 0, 100% 0, 100% calc(100% - 34px), calc(100% - 34px) 100%, 0 100%)",
          boxShadow: `inset 0 1px 0 ${night ? "#ffffff14" : "#ffffff80"}`,
          color: penInk,
          ...HAND,
        }}
        aria-label={`${person.name}'s sticky${label ? `, ${label}` : ""}`}
      >
        <h3 className="flex items-baseline justify-between gap-2 leading-none" style={{ color: ink }}>
          {/* The "1 of 2" rides at the end of the name, so a narrow note cuts it before the name. */}
          <span className="min-w-0 truncate">
            <span className="font-bold" style={{ fontSize: fs(56, 14) }}>{person.name}</span>
            {label && <span className="ml-2 font-semibold opacity-80" style={{ fontSize: fs(30, 8) }}>{label}</span>}
          </span>
          {big && onEdit && !editing && !saving && (
            <button
              type="button"
              onClick={() => {
                setEditFrom(lines.map((t) => t.id));
                setEditing(ordered.map((t) => ({ key: t.id, id: t.id, text: t.text })));
              }}
              aria-label={`Edit ${person.name}'s sticky`}
              className="pointer-events-auto relative z-20 -my-2.5 ml-auto flex h-11 w-11 shrink-0 items-center justify-center self-center text-[24px]"
              style={{ color: ink, fontFamily: "system-ui, sans-serif" }}
            >
              ✎
            </button>
          )}
          {onAdd && !editing && (
            <button
              type="button"
              onClick={onAdd}
              aria-label={`Add a to-do for ${person.name}`}
              className="pointer-events-auto relative z-20 -my-2.5 -mr-2.5 flex h-11 w-11 shrink-0 items-center justify-center self-center"
            >
              <span
                className="flex items-center justify-center rounded-full border-2 font-bold leading-none"
                style={{ borderColor: ink, color: ink, width: "min(26px, 9cqmin)", height: "min(26px, 9cqmin)", fontSize: "min(19px, 6.5cqmin)", fontFamily: "system-ui, sans-serif" }}
                aria-hidden
              >
                +
              </span>
            </button>
          )}
        </h3>
        {editing ? (
          <div className="pointer-events-auto mt-1.5 flex min-h-0 flex-1 flex-col" style={{ fontFamily: "system-ui, sans-serif" }}>
            <div className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto">
            {editing.map((row, i) => (
              <div key={row.key} className="flex items-center gap-2">
                <input
                  value={row.text}
                  maxLength={120}
                  aria-label={`Line ${i + 1}`}
                  placeholder="New line"
                  onChange={(e) => setEditing(editing.map((r, j) => (j === i ? { ...r, text: e.target.value } : r)))}
                  className="min-h-11 min-w-0 flex-1 rounded-lg border bg-white/80 px-2.5 text-[17px]"
                  style={{ borderColor: penInk, color: "#26232b" }}
                />
                <button type="button" aria-label={`Delete ${row.text || "this line"}`} onClick={() => setEditing(editing.filter((_, j) => j !== i))} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[26px] opacity-70">
                  ×
                </button>
              </div>
            ))}
            <button type="button" onClick={() => setEditing([...editing, { key: `new-${Date.now()}`, id: null, text: "" }])} className="min-h-11 shrink-0 self-start rounded-full border px-4 text-[16px] font-semibold" style={{ borderColor: penInk }}>
              + Add a line
            </button>
            </div>
            <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 pr-6 pt-2 text-[16px] font-semibold">
              {askDrop ? (
                <>
                  <span>Delete {changes(editing).removed.length === 1 ? "1 line" : `${changes(editing).removed.length} lines`}?</span>
                  <button type="button" onClick={() => setAskDrop(false)} className="min-h-11 rounded-full border px-4" style={{ borderColor: penInk }}>No</button>
                  <button type="button" onClick={() => void finish()} className="min-h-11 rounded-full px-4 text-white" style={{ background: "#9b2c2c" }}>Yes</button>
                </>
              ) : (
                <>
                  <button type="button" onClick={() => setEditing(null)} className="min-h-11 rounded-full border px-4" style={{ borderColor: penInk }}>Cancel</button>
                  <button type="button" onClick={() => void finish()} className="min-h-11 rounded-full px-5 text-white" style={{ background: "#2f6b3a" }}>Done</button>
                </>
              )}
            </div>
          </div>
        ) : (
        /* Enlarged, long wrapped lines may not all fit, so the list scrolls; its blank space still puts the sticky back. */
        <ul
          className={`mt-1.5 flex min-h-0 flex-1 flex-col ${big ? "pointer-events-auto overflow-y-auto" : "overflow-hidden"}`}
          onClick={big && onClose ? (e) => e.target === e.currentTarget && onClose() : undefined}
        >
          {ordered.map((t) => {
            const on = isOn(t);
            const going = !!leaving[t.id];
            return (
              <li key={t.id} className={`flex items-start gap-2 ${going ? "sticky-vanish" : ""}`} style={going ? { animationDuration: `${VANISH_MS}ms` } : undefined}>
                <button
                  type="button"
                  aria-pressed={on}
                  disabled={going}
                  onClick={() => onTick(t.id, !on)}
                  className="pointer-events-auto relative z-10 flex w-full items-start gap-[0.4em] py-[0.12em] text-left font-semibold leading-[1.05]"
                  // On the board, sizes follow the sticky's short side, so a sticky grown taller keeps its writing size.
                  style={big ? { fontSize: "min(44px, 9.5cqw, 6cqh)", minHeight: "min(44px, 12cqh)" } : { fontSize: "min(31px, 6.6cqmin)", minHeight: "min(44px, 12cqmin)" }}
                >
                  <span className="relative mt-[0.18em] h-[0.9em] w-[0.9em] shrink-0 rounded-[0.18em] border-[0.09em]" style={{ borderColor: penInk, opacity: 0.85 }}>
                    {on && <span className="absolute -left-[0.05em] -top-[0.42em] text-[1.25em] font-bold leading-none" style={{ color: ink }} aria-hidden>✓</span>}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span
                      data-line
                      className={`block ${big ? "line-clamp-2" : "line-clamp-1"}`}
                      style={on ? { textDecorationLine: "line-through", textDecorationThickness: "0.1em", textDecorationColor: ink, opacity: 0.6 } : undefined}
                    >
                      {t.text}
                      
                    </span>
                  </span>
                </button>
                {big && onDelete && t.added_here && !going &&
                  (confirming === t.id ? (
                    <span className="pointer-events-auto relative z-10 flex shrink-0 items-center gap-1.5 self-center text-[18px] font-semibold" style={{ fontFamily: "system-ui, sans-serif" }}>
                      Delete?
                      <button type="button" onClick={() => { setConfirming(null); onDelete(t.id); }} className="rounded-full px-3 py-1.5 text-white" style={{ background: "#9b2c2c" }}>Yes</button>
                      <button type="button" onClick={() => setConfirming(null)} className="rounded-full border px-3 py-1.5" style={{ borderColor: penInk }}>No</button>
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirming(t.id)}
                      aria-label={`Delete ${t.text}`}
                      className="pointer-events-auto relative z-10 flex h-11 w-11 shrink-0 items-center justify-center self-center rounded-full text-[26px] opacity-70"
                      style={{ fontFamily: "system-ui, sans-serif" }}
                    >
                      ×
                    </button>
                  ))}
              </li>
            );
          })}
          {lines.length === 0 && <li className="mt-2 opacity-70" style={{ fontSize: fs(31, 9) }}>All done!</li>}
        </ul>
        )}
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

// A sticky on the board is a square; it grows taller or wider, up to its cell,
// only when its lines don't fit (a line cut short, or more lines than room).
const SLACK = 6;

function SquareFit({ children }: { children: ReactNode }) {
  const [grow, setGrow] = useState({ w: 0, h: 0 });
  const ref = useCallback((el: HTMLDivElement | null) => {
    if (!el) return;
    const check = () => {
      const ul = el.querySelector("ul");
      if (!ul) return;
      const tall = ul.scrollHeight > ul.clientHeight + SLACK;
      // A few px of slant from the handwriting font isn't overflow.
      const long = Array.from(ul.querySelectorAll<HTMLElement>("[data-line]")).some((line) => line.scrollHeight > line.clientHeight + SLACK || line.scrollWidth > line.clientWidth + SLACK);
      setGrow((g) => {
        const next = { w: long ? Math.min(1, g.w + 0.2) : g.w, h: tall ? Math.min(1, g.h + 0.2) : g.h };
        return next.w === g.w && next.h === g.h ? g : next;
      });
    };
    const own = new ResizeObserver(() => el.offsetParent && check());
    own.observe(el);
    // A new cell size (more items, rotation) starts again from a square.
    let cell = "";
    const parent = new ResizeObserver(([entry]) => {
      // Hidden (another view is showing): keep the size it had.
      if (!entry.contentRect.width) return;
      const size = `${Math.round(entry.contentRect.width)}x${Math.round(entry.contentRect.height)}`;
      if (cell && size !== cell) setGrow({ w: 0, h: 0 });
      cell = size;
    });
    if (el.parentElement) parent.observe(el.parentElement);
    void document.fonts?.ready.then(check);
    return () => {
      own.disconnect();
      parent.disconnect();
    };
  }, []);
  // The sticky sits 8px below the top of this box (room for its pin).
  const side = "min(100cqw, 100cqh - 8px)";
  return (
    <div
      ref={ref}
      className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2"
      style={{
        width: `calc(${side} + (100cqw - ${side}) * ${grow.w})`,
        height: `calc(${side} + 8px + (100cqh - 8px - ${side}) * ${grow.h})`,
        containerType: "size",
      }}
    >
      {children}
    </div>
  );
}

type Item = { key: string; name: string; sticky?: { person: DisplayMember; slot: number; lines: DisplayChore[]; label: string | null }; pin?: DisplayPin };

// Every sticky and card on the board at once, shrinking as more are added.
// Tapping one (anywhere but a line) enlarges it, centred; tapping it again
// puts it back. Lines cross off by tap in either size. Crossed-off lines stay
// until the household's midnight after done_at, then fade out and close up.
// Without JS, enlarging works through :target links.
const noSubscribe = () => () => {};

// Something in Recently removed: a sticker (with where it was) or a card.
type Removed = { key: string; at: string; sticker?: RemovedSticker; card?: RemovedCard };

// A new sticker's key, slight turn and spot near the middle of the board.
function freshSticker(): { key: string; turn: number; spot: [number, number, number, number] } {
  return {
    key: `k-${crypto.randomUUID().replace(/-/g, "").slice(0, 12)}`,
    turn: Math.round(Math.random() * 20 - 10),
    spot: [0.4 + Math.random() * 0.1, 0.35 + Math.random() * 0.1, 0.09, 0.14],
  };
}

export function Board({ data, pins, chores, pictures = [], onCard, ticks, onTick, onAdd, onDelete, onEdit, saveFailed, today, tz, theme, full = false, saver = false, onFull, onLayout }: {
  data: DisplayData; pins: DisplayPin[]; chores: DisplayChore[]; ticks: Ticks; onTick: (id: string, done: boolean) => void;
  pictures?: DisplayCard[]; onCard?: (id: string, action: CardAction) => Promise<string | null>;
  onAdd: (memberId: string, text: string) => Promise<boolean>; onDelete: (id: string) => Promise<boolean>;
  onEdit?: (memberId: string, edit: StickyEdit) => Promise<boolean>;
  saveFailed: boolean; today: string; tz: string; theme: Theme;
  full?: boolean; onFull?: () => void;
  // The screen saver: the board alone, without the Shelf button.
  saver?: boolean;
  onLayout?: (layout: { boxes: Record<string, BoardBox>; order: string[]; stickers: Record<string, BoardSticker> }, saved: Promise<unknown>) => void;
}) {
  // Once there are pictures, the area stays so taking the last one down keeps its place.
  const [showPictures, setShowPictures] = useState(pictures.length > 0);
  if (pictures.length > 0 && !showPictures) setShowPictures(true);
  // Full screen needs the page's script; without it the button would do nothing.
  const scripted = useSyncExternalStore(noSubscribe, () => true, () => false);
  const addRef = useRef<HTMLDetailsElement>(null);
  const [addFor, setAddFor] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const cards = boardPins(pins, today);
  // Chores whose person is null or no longer a member match no one, so they don't show.
  const people = data.members.filter((m) => m.does_chores !== false && chores.some((t) => t.member_id === m.id));
  const live = liveChores(chores, ticks, today, tz).map((t) => t.id);
  const key = live.join(",");
  const [prevKey, setPrevKey] = useState(key);
  const [leaving, setLeaving] = useState<Record<string, true>>({});
  const [big, setBig] = useState<string | null>(null);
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

  const items: Item[] = [];
  for (const person of people) {
    const lines = chores.filter((t) => t.member_id === person.id && (live.includes(t.id) || leaving[t.id]));
    const n = Math.max(1, Math.ceil(lines.length / LINES));
    for (let i = 0; i < n; i++) {
      const label = n > 1 ? `${i + 1} of ${n}` : null;
      items.push({
        key: `s-${person.id}-${i}`,
        name: `${person.name}'s sticky${label ? ` ${label}` : ""}`,
        sticky: { person, slot: Math.min(data.members.indexOf(person), theme.cards.length - 1), lines: lines.slice(i * LINES, i * LINES + LINES), label },
      });
    }
  }
  for (const pin of cards) items.push({ key: `p-${pin.id}`, name: `the ${pin.title} card`, pin });
  const { cols, rows } = fit(items.length);
  const boardRef = useRef<HTMLDivElement>(null);
  // Stickers: what each one is and how far it's turned; their spots are with the rest.
  const savedStickers = data.layout?.stickers;
  const stickersKey = JSON.stringify(savedStickers ?? {});
  const [prevStickers, setPrevStickers] = useState(stickersKey);
  const [stickers, setStickers] = useState<Record<string, BoardSticker>>(savedStickers ?? {});
  // Taken down here: one never comes back from a copy of the board that predates the save.
  const [goneKeys, setGoneKeys] = useState<string[]>([]);
  if (stickersKey !== prevStickers) {
    setPrevStickers(stickersKey);
    setStickers(Object.fromEntries(Object.entries(savedStickers ?? {}).filter(([k]) => !goneKeys.includes(k))));
    // Once a copy of the board shows it down, it's no longer held back: put back on another screen, it shows here.
    const still = goneKeys.filter((k) => savedStickers && k in savedStickers);
    if (still.length !== goneKeys.length) setGoneKeys(still);
  }
  const stickersRef = useRef(stickers);
  // Stickers taken down here, so the save can tell them from ones texted in since.
  const goneRef = useRef(new Set<string>());
  useEffect(() => {
    stickersRef.current = stickers;
  }, [stickers]);
  const [tray, setTray] = useState<"now" | "more" | "mine" | null>(null);
  // Recently removed: what the server keeps, plus what came down here since the last refresh.
  const [downHere, setDownHere] = useState<Removed[]>([]);
  const [emptied, setEmptied] = useState<string[]>([]);
  const [showRemoved, setShowRemoved] = useState(false);
  const [emptying, setEmptying] = useState(false);
  const [removedNote, setRemovedNote] = useState<string | null>(null);
  // Ours: stickers texted in. One asked about (Remove from Ours), and ones removed here since the last refresh.
  const [forgetting, setForgetting] = useState<string | null>(null);
  const [forgot, setForgot] = useState<string[]>([]);
  const [forgetFailed, setForgetFailed] = useState(false);
  // Categories changed here, kept until the next refresh brings the same from GVAS.
  const [movedHere, setMovedHere] = useState<Record<string, { from: string; to: string }>>({});
  const [catsHere, setCatsHere] = useState<{ from: string; list: string[] } | null>(null);
  const [ourTab, setOurTab] = useState(ALL);
  const [sorting, setSorting] = useState<string | null>(null);
  const [editingCats, setEditingCats] = useState(false);
  const [catNote, setCatNote] = useState<string | null>(null);
  const [newCat, setNewCat] = useState("");
  const serverCats = data.sticker_categories?.length ? data.sticker_categories : OURS_CATEGORIES;
  // Each refresh drops what GVAS now shows changed, so a later change from elsewhere isn't overridden.
  const [seen, setSeen] = useState(data);
  if (seen !== data) {
    setSeen(data);
    const sent = new Map((data.my_stickers ?? []).map((s) => [s.id, categoryOf(s)]));
    setMovedHere((m) => Object.fromEntries(Object.entries(m).filter(([id, v]) => sent.get(id) === v.from)));
    if (catsHere && catsHere.from !== serverCats.join("\n")) setCatsHere(null);
  }
  const cats = catsHere && catsHere.from === serverCats.join("\n") ? catsHere.list : serverCats;
  const mine = (data.my_stickers ?? [])
    .filter((s) => !forgot.includes(s.id))
    .map((s) => (movedHere[s.id]?.from === categoryOf(s) ? { ...s, category: movedHere[s.id].to } : s));
  const tab = ourTab === ALL || cats.includes(ourTab) ? ourTab : ALL;
  const inTab = tab === ALL ? mine : mine.filter((s) => categoryOf(s) === tab);
  const [oursShown, setOursShown] = useState(OURS_PAGE);
  // A name as GVAS keeps it: an existing tab in any case, else one line with a capital first letter.
  const tabName = (raw: string) => {
    const said = raw.split(/\s+/).filter(Boolean).join(" ").slice(0, 30);
    return cats.find((c) => c.toLowerCase() === said.toLowerCase()) ?? said.charAt(0).toUpperCase() + said.slice(1);
  };
  const withTab = (list: string[], name: string) => (list.includes(name) ? list : [...list.filter((c) => c !== "Other"), name, ...(list.includes("Other") ? ["Other"] : [])]);
  const moveAll = (from: string, to: string) =>
    setMovedHere((m) => {
      const next = { ...m };
      for (const s of mine) if (categoryOf(s) === from) next[s.id] = { from: categoryOf((data.my_stickers ?? []).find((o) => o.id === s.id) ?? s), to };
      return next;
    });
  const moveTo = async (id: string, raw: string) => {
    const to = tabName(raw);
    if (!to) return;
    const res = await fetch(`/display/stickers/${encodeURIComponent(id)}/category`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ category: to }), cache: "no-store" }).catch(() => null);
    if (!res?.ok) return setCatNote("Couldn’t move it, try again.");
    const was = (data.my_stickers ?? []).find((s) => s.id === id);
    setMovedHere((m) => ({ ...m, [id]: { from: was ? categoryOf(was) : "Other", to } }));
    if (!cats.includes(to)) setCatsHere({ from: serverCats.join("\n"), list: withTab(cats, to) });
    setCatNote(null);
    setNewCat("");
    setSorting(null);
  };
  const changeCats = async (action: "add" | "rename" | "drop", category: string, raw = "") => {
    const to = raw ? tabName(raw) : "";
    if ((action === "add" && !tabName(category)) || (action === "rename" && (!to || to === category))) return;
    const res = await fetch("/display/sticker-categories", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, category: action === "add" ? tabName(category) : category, new_name: to }), cache: "no-store" }).catch(() => null);
    if (!res?.ok) return setCatNote(action === "add" && cats.length >= 20 ? "Ours holds 20 categories; drop one first." : "Couldn’t change it, try again.");
    const sent = ((await res.json().catch(() => null)) as { categories?: string[] | null } | null)?.categories;
    const list = action === "add" ? withTab(cats, tabName(category)) : action === "rename" ? [...new Set(cats.map((c) => (c === category ? to : c)))] : cats.filter((c) => c !== category);
    setCatsHere({ from: serverCats.join("\n"), list: sent?.length ? sent : list });
    if (action !== "add") moveAll(category, action === "rename" ? to : "Other");
    if (tab === category) setOurTab(action === "rename" ? to : ALL);
    setCatNote(null);
    setNewCat("");
  };
  const titles = Object.fromEntries((data.my_stickers ?? []).map((s) => [MINE + s.id.replace(/-/g, ""), s.title]));
  const nameOf = (kind: string) => titles[kind] ?? stickerName(kind);
  const [full30, setFull30] = useState(false);
  const turning = useRef<{ key: string; cx: number; cy: number; a0: number; t0: number } | null>(null);
  // With samples on the board every spot is shaped by them, so moves stay on this screen.
  const samplesShown = [...chores, ...(data.pins ?? []), ...(data.cards ?? [])].some((x) => isSample(x.id));
  const takingDown = useRef(false);
  // A take-down that didn't save is sent on its own until it does. It carries no
  // positions, so it can't undo moves made since, here or on another screen.
  const takeDown = (tries: number) => {
    const gone = [...goneRef.current];
    if (!gone.length || tries >= 30) {
      takingDown.current = false;
      return;
    }
    void fetch("/display/board/layout", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ gone }), cache: "no-store" })
      .then((res) => res.ok)
      .catch(() => false)
      .then((ok) => {
        if (ok) {
          takingDown.current = false;
          for (const k of gone) goneRef.current.delete(k);
        } else setTimeout(() => takeDown(tries + 1), 20_000);
      });
  };
  // The newest move that didn't save (offline): sent again every 20 s, and as soon as
  // the network is back, until it saves or a newer move replaces it.
  const unsaved = useRef<{ boxes: Record<string, BoardBox>; order: string[]; n: number } | null>(null);
  const moves = useRef(0);
  const sendLayout = (boxes: Record<string, BoardBox>, order: string[]) => {
    const gone = [...goneRef.current];
    const put = fetch("/display/board/layout", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ boxes, order, stickers: stickersRef.current, gone }), cache: "no-store" })
      .then((res) => res.ok)
      .catch(() => false);
    void put.then((ok) => {
      // Saved: those are down on the server, so a later save doesn't take one put back elsewhere down again.
      if (ok) for (const k of gone) goneRef.current.delete(k);
      if (ok || !goneRef.current.size || takingDown.current) return;
      takingDown.current = true;
      takeDown(0);
    });
    return put;
  };
  // Layout saves go one after another, so an older retry can never land after a newer move.
  const chain = useRef<Promise<unknown>>(Promise.resolve());
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const resend = useRef(() => {});
  const queueLayout = (boxes: Record<string, BoardBox>, order: string[], n: number, retry = false) => {
    // A retry whose move has saved (or been replaced) by its turn isn't sent again.
    const put = chain.current.then(() => (retry && unsaved.current?.n !== n ? true : sendLayout(boxes, order)));
    chain.current = put;
    void put.then((ok) => {
      if (moves.current !== n) return;
      unsaved.current = ok ? null : { boxes, order, n };
      if (!ok && !timer.current) timer.current = setTimeout(() => resend.current(), 20_000);
    });
    return put;
  };
  useEffect(() => {
    resend.current = () => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = null;
      const u = unsaved.current;
      if (u && moves.current === u.n) void queueLayout(u.boxes, u.order, u.n, true);
    };
  });
  useEffect(() => {
    const up = () => resend.current();
    window.addEventListener("online", up);
    return () => {
      window.removeEventListener("online", up);
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);
  const mover = useBoardMove(boardRef, data.layout, async (boxes, order) => {
    if (samplesShown) return true;
    const put = queueLayout(boxes, order, ++moves.current);
    onLayout?.({ boxes, order, stickers: stickersRef.current }, put);
    return put;
  });
  const onBoard = new Set([...Object.keys(stickers), ...pictures.map((c) => `c-${c.id}`)]);
  const removed = [
    ...new Map(
      [
        ...Object.entries(data.layout?.removed ?? {}).map(([key, r]): Removed => ({ key, at: r.at, sticker: r })),
        ...(data.removed_cards ?? []).map((c): Removed => ({ key: `c-${c.id}`, at: c.down_at, card: c })),
        ...downHere,
      ].map((r) => [r.key, r]),
    ).values(),
  ]
    .filter((r) => !onBoard.has(r.key) && !emptied.includes(r.key))
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  // Off the Pinboard with the ✕, no Yes: it waits in Recently removed.
  const takeDownSticker = (k: string) => {
    const st = stickersRef.current[k];
    if (!st) return;
    const box = mover.box(k);
    const next = { ...stickersRef.current };
    delete next[k];
    goneRef.current.add(k);
    setGoneKeys((g) => [...g, k]);
    stickersRef.current = next;
    setStickers(next);
    mover.remove(k);
    if (box) setDownHere((d) => [...d.filter((r) => r.key !== k), { key: k, at: new Date().toISOString(), sticker: { ...st, box, at: new Date().toISOString() } }]);
  };
  const cardAct = onCard && (async (id: string, action: CardAction) => {
    const card = pictures.find((c) => c.id === id);
    const error = await onCard(id, action);
    if (!error && action === "delete" && card) {
      const at = new Date().toISOString();
      setDownHere((d) => [...d.filter((r) => r.key !== `c-${id}`), { key: `c-${id}`, at, card: { ...card, down_at: at } }]);
    }
    return error;
  });
  const putBack = async (r: Removed) => {
    if (r.sticker) {
      if (Object.keys(stickersRef.current).length >= 30) return setRemovedNote("The board has 30 stickers; take one down first.");
      const res = await fetch(`/display/board/stickers/${encodeURIComponent(r.key)}/back`, { method: "POST", cache: "no-store" }).catch(() => null);
      if (!res?.ok) {
        const body = (await res?.json().catch(() => null)) as { error?: string } | null;
        return setRemovedNote(body?.error ?? "Couldn't put it back, try again.");
      }
      goneRef.current.delete(r.key);
      setGoneKeys((g) => g.filter((k) => k !== r.key));
      const next = { ...stickersRef.current, [r.key]: { kind: r.sticker.kind, turn: r.sticker.turn } };
      stickersRef.current = next;
      setStickers(next);
      mover.add(r.key, r.sticker.box);
    } else if (r.card && onCard) {
      const error = await onCard(r.card.id, "undelete");
      if (error) return setRemovedNote(error);
    }
    setDownHere((d) => d.filter((x) => x.key !== r.key));
    setRemovedNote(null);
  };
  const emptyAll = async () => {
    const res = await fetch("/display/board/removed", { method: "DELETE", cache: "no-store" }).catch(() => null);
    setEmptying(false);
    if (!res?.ok) return setRemovedNote("Couldn't empty it, try again.");
    setEmptied((e) => [...e, ...removed.map((r) => r.key)]);
    setDownHere([]);
    setRemovedNote(null);
  };
  const putUp = (kind: string) => {
    if (Object.keys(stickersRef.current).length >= 30) return setFull30(true);
    const { key, turn, spot } = freshSticker();
    const next = { ...stickersRef.current, [key]: { kind, turn } };
    stickersRef.current = next;
    setStickers(next);
    mover.add(key, spot);
    setTray(null);
  };
  const anchor = (i: number) => `big-${i}`;
  // The enlarged item can drop off the board (a card expires, lines vanish).
  const open = items.some((item) => item.key === big) ? big : null;
  // A link opened in a new tab enlarges through :target, so only then follow
  // the #cork link to clear it.
  const close = (e: MouseEvent) => {
    if (!window.location.hash) e.preventDefault();
    setBig(null);
  };
  // Keyboard focus moves into the enlarged item; the board behind is inert.
  const corkRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (open) corkRef.current?.querySelector<HTMLElement>(`[data-big="${open}"] > div > a`)?.focus({ preventScroll: true });
  }, [open]);

  const face = (item: Item, i: number, enlarged: boolean) => {
    const tilt = enlarged ? 0 : i % 3 === 0 ? -1.1 : i % 3 === 1 ? 0.9 : -0.4;
    return item.sticky ? (
      <Sticky {...item.sticky} leaving={leaving} ticks={ticks} onTick={onTick} theme={theme} tilt={tilt} big={enlarged}
        onAdd={() => {
          setBig(null);
          setAddFor(item.sticky!.person.id);
          setAdding(true);
          addRef.current?.setAttribute("open", "");
        }}
        onDelete={(id) => void onDelete(id)}
        onEdit={onEdit && ((edit) => onEdit(item.sticky!.person.id, edit))}
        onClose={() => {
        setBig(null);
        if (window.location.hash) window.location.hash = "cork";
      }} />
    ) : item.pin ? (
      <Card data={data} pin={item.pin} tilt={tilt} today={today} tz={tz} theme={theme} big={enlarged} />
    ) : null;
  };
  // Cameron's seamless cork photo, tiled (512 px, 66 KB); dimmed at night.
  const cork: CSSProperties = theme.night
    ? { background: "linear-gradient(#14100cc7, #14100cc7), url(/display/cork.webp) 0 0 / 320px 320px, #26211b", borderColor: "#3a3127" }
    : { background: "url(/display/cork.webp) 0 0 / 320px 320px, #c99a64", borderColor: "#c4a77b" };
  return (
    <>
      {/* Full screen leaves room on the right for the clock and the way back. */}
      <div className={`mb-2 ${full && !adding ? "hidden" : "flex"} flex-wrap items-center gap-x-3 gap-y-1`}>
        <h2 className="shrink-0 whitespace-nowrap text-[22px] font-bold min-[1100px]:text-[26px]" style={SERIF}>Pinboard</h2>
        <AddTodo data={data} onAdd={onAdd} theme={theme} detailsRef={addRef} who={addFor} setWho={setAddFor} onToggle={setAdding} />
        {onFull && scripted && !full && (
          <button type="button" onClick={onFull} className="flex min-h-11 shrink-0 items-center" aria-label="Full screen">
            <span className="whitespace-nowrap rounded-full border px-3 py-1 text-[14px] font-semibold min-[1100px]:text-[15px]" style={{ background: theme.panel, borderColor: theme.line }}>
              <span className="mr-1" aria-hidden>⤢</span>Full screen
            </span>
          </button>
        )}
        {scripted && (
          <button type="button" onClick={() => setTray("now")} className="flex min-h-11 shrink-0 items-center whitespace-nowrap rounded-full border px-3.5 text-[14px] font-semibold min-[1100px]:text-[15px]" style={{ borderColor: theme.line, background: theme.panel, color: theme.ink }}>
            <span className="mr-1" aria-hidden>★</span>Stickers
          </button>
        )}
        {scripted && removed.length > 0 && (
          <button type="button" onClick={() => (setRemovedNote(null), setShowRemoved(true))} className="flex min-h-11 shrink-0 items-center whitespace-nowrap rounded-full border px-3.5 text-[14px] font-semibold min-[1100px]:text-[15px]" style={{ borderColor: theme.line, background: theme.panel, color: theme.ink }}>
            Recently removed ({removed.length})
          </button>
        )}
        {saveFailed ? (
          <p role="status" className="rounded-full px-3 py-1 text-[14px] font-semibold min-[1100px]:text-[15px]" style={{ background: theme.night ? "#4a2a1c" : "#f6dcc8", color: theme.night ? "#f3b48c" : "#8a3b12" }}>
            Couldn&apos;t save, try again
          </p>
        ) : full ? (
          <span className="flex-1" />
        ) : (
          <p className="min-w-[11rem] flex-1 text-right text-[13px] min-[1100px]:text-[14px]" style={{ color: theme.muted }}>Tap a line to cross it off. Tap a sticky to make it big.</p>
        )}
      </div>
      <div ref={boardRef} className="relative flex min-h-0 flex-1 flex-col rounded-2xl border-[6px]" style={cork}>
      <div
        id="cork"
        ref={corkRef}
        className={`${mover.free ? "" : "relative "}grid min-h-0 flex-1 gap-x-4 gap-y-3 p-3 min-[1100px]:gap-x-5 min-[1100px]:p-4`}
        style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))` }}
      >
        {items.map((item, i) => (
          <div key={item.key} inert={open !== null} className="relative min-h-0 min-w-0" style={{ containerType: "size", opacity: open === item.key ? 0.35 : 1, ...mover.place(item.key, item.pin ? 40 : 10) }} {...mover.item(item.key, !!item.sticky)}>
            {mover.held === item.key && <ResizeHandle {...mover.handle(item.key, !!item.sticky)} />}
            <a
              href={`#${anchor(i)}`}
              aria-label={`Make ${item.name} big`}
              className="absolute inset-0"
              onClick={(e) => {
                e.preventDefault();
                setBig(item.key);
              }}
            />
            {item.sticky ? (
              <SquareFit key={item.sticky.lines.map((t) => `${t.id}:${t.text}`).join("|")}>{face(item, i, false)}</SquareFit>
            ) : (
              face(item, i, false)
            )}
          </div>
        ))}
        {items.length === 0 && (
          <p className="flex items-center justify-center text-[18px]" style={{ color: theme.night ? theme.muted : "#5a4630" }}>Nothing pinned right now.</p>
        )}
        {Object.entries(stickers).map(([k, st]) => {
          const at = mover.place(k, 30);
          if (!at?.position) return null;
          const turnTo = (e: React.PointerEvent<HTMLElement>) => {
            const t = turning.current;
            if (!t || t.key !== k) return;
            e.stopPropagation();
            const turn = Math.round(t.t0 + ((Math.atan2(e.clientY - t.cy, e.clientX - t.cx) - t.a0) * 180) / Math.PI);
            const next = { ...stickersRef.current, [k]: { ...st, turn: ((turn + 540) % 360) - 180 } };
            stickersRef.current = next;
            setStickers(next);
          };
          return (
            <div key={k} inert={open !== null} className="relative" style={at} {...mover.item(k, false)} data-sticker aria-label={nameOf(st.kind)}>
              <div className="pointer-events-none h-full w-full" style={{ transform: `rotate(${st.turn}deg)` }}><StickerArt kind={st.kind} /></div>
              {mover.held === k && (
                <>
                  <ResizeHandle {...mover.handle(k, false)} />
                  <span
                    role="button"
                    aria-label="Turn the sticker"
                    className="absolute -left-3 -top-3 z-50 flex h-11 w-11 items-center justify-center rounded-full border-2 bg-white text-[20px] shadow-lg"
                    style={{ borderColor: "#2f6b3a", color: "#2f6b3a", touchAction: "none" }}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      const r = (e.currentTarget.parentElement as HTMLElement).getBoundingClientRect();
                      const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
                      turning.current = { key: k, cx, cy, a0: Math.atan2(e.clientY - cy, e.clientX - cx), t0: st.turn };
                      e.currentTarget.setPointerCapture?.(e.pointerId);
                    }}
                    onPointerMove={turnTo}
                    onPointerUp={(e) => {
                      e.stopPropagation();
                      if (turning.current) mover.save();
                      turning.current = null;
                    }}
                    onPointerCancel={() => (turning.current = null)}
                  >
                    ⟳
                  </span>
                  <RedX label="Take down sticker" style={xCorner(mover.box(k))} onClick={() => takeDownSticker(k)} />
                </>
              )}
            </div>
          );
        })}
        {showRemoved && (
          <div className="fixed inset-0 z-[80] flex items-center justify-center" style={{ background: "#0005" }} onClick={(e) => e.target === e.currentTarget && setShowRemoved(false)}>
            <div className="relative m-3 w-full max-w-[760px] rounded-2xl p-4 shadow-xl" style={{ background: theme.panel, color: theme.ink }}>
              <CloseX onClose={() => (setShowRemoved(false), setEmptying(false))} label="Close Recently removed" className="absolute right-3 top-3" style={{ background: theme.panel, borderColor: theme.line, color: theme.ink }} />
              <p className="pr-14 text-[18px] font-semibold">Recently removed</p>
              <p role="status" className="mt-1 pr-14 text-[14px]" style={{ color: removedNote ? "#8a3b12" : theme.muted }}>
                {removedNote ?? "Kept for 30 days. Put back puts it where it was."}
              </p>
              {removed.length === 0 ? (
                <p className="mt-3 text-[16px]" style={{ color: theme.muted }}>Nothing here.</p>
              ) : (
                <div className="mt-3 grid max-h-[min(460px,calc(100dvh-240px))] grid-cols-4 gap-3 overflow-y-auto overscroll-contain min-[1100px]:grid-cols-6">
                  {removed.map((r) => {
                    const name = r.sticker ? nameOf(r.sticker.kind).toLowerCase() : r.card?.title || "card";
                    return (
                      <div key={r.key} className="flex min-w-0 flex-col items-stretch gap-1">
                        <div className="flex aspect-square items-center justify-center overflow-hidden rounded-xl border p-2" style={{ borderColor: theme.line }}>
                          {r.sticker ? (
                            <div className="h-full w-full" style={{ transform: `rotate(${r.sticker.turn}deg)` }}><StickerArt kind={r.sticker.kind} /></div>
                          ) : r.card ? (
                            <div className="h-full w-[80%]"><CardFace card={r.card} big={false} /></div>
                          ) : null}
                        </div>
                        <button type="button" aria-label={`Put back the ${name}`} onClick={() => void putBack(r)} className="min-h-11 rounded-full border text-[13px] font-semibold" style={{ borderColor: theme.line }}>
                          Put back
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
              {removed.length > 0 && (
                <div className="mt-3 flex flex-wrap items-center justify-end gap-3">
                  {emptying ? (
                    <>
                      <span className="text-[15px] font-semibold">Empty for good? This can&apos;t be undone.</span>
                      <button type="button" onClick={() => setEmptying(false)} className="min-h-11 rounded-xl border px-5 text-[16px] font-semibold" style={{ borderColor: theme.line }}>Keep</button>
                      <button type="button" onClick={() => void emptyAll()} className="min-h-11 rounded-xl px-5 text-[16px] font-semibold text-white" style={{ background: "#8a3b12" }}>Yes, empty</button>
                    </>
                  ) : (
                    <button type="button" onClick={() => setEmptying(true)} className="min-h-11 rounded-xl border px-5 text-[16px] font-semibold" style={{ borderColor: theme.line, color: "#8a3b12" }}>Empty</button>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
        {tray && (
          <div className="fixed inset-0 z-[80] flex items-center justify-center" style={{ background: "#0005" }} onClick={(e) => e.target === e.currentTarget && setTray(null)}>
            <div className="relative m-3 w-full max-w-[760px] rounded-2xl p-4 shadow-xl" style={{ background: theme.panel, color: theme.ink }}>
              <CloseX onClose={() => setTray(null)} label="Close stickers" className="absolute right-3 top-3" style={{ background: theme.panel, borderColor: theme.line, color: theme.ink }} />
              <div className="flex gap-2">
                {(["now", "more", "mine"] as const).map((t) => (
                  <button key={t} type="button" aria-pressed={tray === t} onClick={() => setTray(t)} className="min-h-11 rounded-full border px-4 text-[15px] font-semibold" style={{ borderColor: theme.line, background: tray === t ? "#2f6b3a" : theme.panel, color: tray === t ? "#fff" : theme.ink }}>
                    {t === "now" ? stickerTray(today).season : t === "more" ? "More" : "Ours"}
                  </button>
                ))}
              </div>
              <p className="mt-2 text-[14px]" style={{ color: theme.muted }}>{full30 ? "The board has 30 stickers; take one down first." : "Tap one to put it up. Hold it to move it, drag the corner to resize, ⟳ to turn."}</p>
              {tray === "mine" ? (
                <>
                  <div className="mt-1 flex items-center gap-2">
                    <p className="flex-1 text-[14px]" style={{ color: theme.muted }}>
                      {mine.length === 0 ? "Text Oma a cut-out picture (or any picture with the word “sticker”) and it’s kept here." : `${mine.length} of 500 kept. Remove takes it out of Ours only. Move puts it in another category.`}
                    </p>
                    <button type="button" onClick={() => { setCatNote(null); setNewCat(""); setEditingCats(true); }} className="min-h-11 shrink-0 rounded-full border px-4 text-[14px] font-semibold" style={{ borderColor: theme.line }}>
                      Categories
                    </button>
                  </div>
                  <OursTabs mine={mine} categories={cats} every at={tab} onAt={(t) => { setOurTab(t); setOursShown(OURS_PAGE); }} pill={(on) => ({ borderColor: theme.line, background: on ? "#2f6b3a" : theme.panel, color: on ? "#fff" : theme.ink })} />
                  <div className="mt-2 grid max-h-[min(420px,calc(100dvh-270px))] grid-cols-4 gap-2 overflow-y-auto overflow-x-hidden overscroll-contain min-[1100px]:grid-cols-6">
                    {inTab.length === 0 && mine.length > 0 && <p className="col-span-full py-4 text-center text-[14px]" style={{ color: theme.muted }}>Nothing in {tab} yet. Move a sticker here, or text Oma.</p>}
                    {inTab.slice(0, oursShown).map((s) => (
                      <div key={s.id} className="flex min-w-0 flex-col items-stretch gap-1">
                        <button type="button" aria-label={`Put up the ${s.title.toLowerCase()}`} className="aspect-square rounded-xl border p-2" style={{ borderColor: theme.line }} onClick={() => putUp(MINE + s.id.replace(/-/g, ""))}>
                          <StickerArt kind={MINE + s.id.replace(/-/g, "")} thumb />
                        </button>
                        <div className="flex gap-1">
                          <button type="button" aria-label={`Move the ${s.title.toLowerCase()} to another category`} onClick={() => { setCatNote(null); setNewCat(""); setSorting(s.id); }} className="min-h-11 min-w-0 flex-1 rounded-full border text-[13px] font-semibold" style={{ borderColor: theme.line }}>
                            Move
                          </button>
                          <button type="button" onClick={() => setForgetting(s.id)} className="min-h-11 min-w-0 flex-1 rounded-full border text-[13px] font-semibold" style={{ borderColor: theme.line, color: "#8a3b12" }}>
                            Remove
                          </button>
                        </div>
                      </div>
                    ))}
                    {inTab.length > oursShown && <ShowMore onMore={() => setOursShown((n) => n + OURS_PAGE)} />}
                  </div>
                </>
              ) : (
                <div className="mt-3 grid grid-cols-6 gap-2 min-[1100px]:grid-cols-8">
                  {stickerTray(today)[tray].map((kind) => (
                    <button key={kind} type="button" aria-label={`Put up the ${stickerName(kind).toLowerCase()}`} className="aspect-square rounded-xl border p-2" style={{ borderColor: theme.line }} onClick={() => putUp(kind)}>
                      <StickerArt kind={kind} />
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
        {sorting && (() => {
          const s = mine.find((m) => m.id === sorting);
          return (
            <div className="fixed inset-0 z-[90] flex items-center justify-center" style={{ background: "#0006" }} onClick={(e) => e.target === e.currentTarget && setSorting(null)}>
              <div className="relative m-3 max-h-[calc(100dvh-24px)] w-full max-w-[520px] overflow-y-auto overscroll-contain rounded-2xl p-5 pt-14 shadow-xl" style={{ background: theme.panel, color: theme.ink }}>
                <CloseX onClose={() => setSorting(null)} label="Leave it where it is" className="absolute right-3 top-3" style={{ background: theme.panel, borderColor: theme.line, color: theme.ink }} />
                <p className="text-[18px] font-semibold">Keep the {(s?.title ?? "sticker").toLowerCase()} in…</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {cats.map((c) => (
                    <button key={c} type="button" aria-pressed={s ? categoryOf(s) === c : false} onClick={() => void moveTo(sorting, c)} className="min-h-11 rounded-full border px-4 text-[15px] font-semibold" style={{ borderColor: theme.line, background: s && categoryOf(s) === c ? "#2f6b3a" : theme.panel, color: s && categoryOf(s) === c ? "#fff" : theme.ink }}>
                      {c}
                    </button>
                  ))}
                </div>
                <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); void moveTo(sorting, newCat); }}>
                  <input value={newCat} onChange={(e) => setNewCat(e.target.value)} maxLength={30} placeholder="A new category" aria-label="A new category" className="min-h-11 min-w-0 flex-1 rounded-xl border px-3 text-[16px]" style={{ borderColor: theme.line, background: theme.panel, color: theme.ink }} />
                  <button type="submit" disabled={!newCat.trim()} className="min-h-11 rounded-xl px-4 text-[15px] font-semibold text-white disabled:opacity-50" style={{ background: "#2f6b3a" }}>Add and move</button>
                </form>
                {catNote && <p role="status" className="mt-2 text-[14px]" style={{ color: "#8a3b12" }}>{catNote}</p>}
              </div>
            </div>
          );
        })()}
        {editingCats && (
          <div className="fixed inset-0 z-[90] flex items-center justify-center" style={{ background: "#0006" }} onClick={(e) => e.target === e.currentTarget && setEditingCats(false)}>
            <div className="relative m-3 max-h-[calc(100dvh-24px)] w-full max-w-[520px] overflow-y-auto overscroll-contain rounded-2xl p-5 pt-14 shadow-xl" style={{ background: theme.panel, color: theme.ink }}>
              <CloseX onClose={() => setEditingCats(false)} label="Close categories" className="absolute right-3 top-3" style={{ background: theme.panel, borderColor: theme.line, color: theme.ink }} />
              <p className="text-[18px] font-semibold">Ours categories</p>
              <p className="mt-1 text-[14px]" style={{ color: theme.muted }}>Rename one by changing its name. Drop moves its stickers to Other; no sticker is removed.</p>
              <div className="mt-3 flex max-h-[min(360px,calc(100dvh-300px))] flex-col gap-2 overflow-y-auto overscroll-contain">
                {cats.map((c) => (
                  <form key={c} className="flex items-center gap-2" onSubmit={(e) => { e.preventDefault(); void changeCats("rename", c, String(new FormData(e.currentTarget).get("name") ?? "")); }}>
                    <input name="name" defaultValue={c} disabled={c === "Other"} maxLength={30} aria-label={`Name for ${c}`} className="min-h-11 min-w-0 flex-1 rounded-xl border px-3 text-[16px] disabled:opacity-60" style={{ borderColor: theme.line, background: theme.panel, color: theme.ink }} />
                    <span className="w-8 shrink-0 text-center text-[14px]" style={{ color: theme.muted }}>{mine.filter((s) => categoryOf(s) === c).length}</span>
                    {c !== "Other" && (
                      <>
                        <button type="submit" className="min-h-11 rounded-xl border px-3 text-[14px] font-semibold" style={{ borderColor: theme.line }}>Rename</button>
                        <button type="button" onClick={() => void changeCats("drop", c)} className="min-h-11 rounded-xl border px-3 text-[14px] font-semibold" style={{ borderColor: theme.line, color: "#8a3b12" }}>Drop</button>
                      </>
                    )}
                  </form>
                ))}
              </div>
              <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); void changeCats("add", newCat); }}>
                <input value={newCat} onChange={(e) => setNewCat(e.target.value)} maxLength={30} placeholder="A new category" aria-label="A new category" className="min-h-11 min-w-0 flex-1 rounded-xl border px-3 text-[16px]" style={{ borderColor: theme.line, background: theme.panel, color: theme.ink }} />
                <button type="submit" disabled={!newCat.trim()} className="min-h-11 rounded-xl px-4 text-[15px] font-semibold text-white disabled:opacity-50" style={{ background: "#2f6b3a" }}>Add</button>
              </form>
              {catNote && <p role="status" className="mt-2 text-[14px]" style={{ color: "#8a3b12" }}>{catNote}</p>}
            </div>
          </div>
        )}
        {forgetting && (
          <div className="fixed inset-0 z-[90] flex items-center justify-center" style={{ background: "#0006" }}>
            <div className="relative m-3 max-w-[420px] rounded-2xl p-5 pt-14 text-center shadow-xl" style={{ background: theme.panel, color: theme.ink }}>
              <CloseX onClose={() => setForgetting(null)} label="Keep it in Ours" className="absolute right-3 top-3" style={{ background: theme.panel, borderColor: theme.line, color: theme.ink }} />
              <p className="text-[18px] font-semibold">Remove the {(mine.find((s) => s.id === forgetting)?.title ?? "sticker").toLowerCase()} from Ours?</p>
              <p className="mt-1 text-[14px]" style={{ color: theme.muted }}>{forgetFailed ? "Couldn’t remove it, try again." : "Any copy on the board stays up. Texting it again brings it back."}</p>
              <div className="mt-4 flex justify-center gap-3">
                <button type="button" onClick={() => setForgetting(null)} className="min-h-11 rounded-xl border px-5 text-[16px] font-semibold" style={{ borderColor: theme.line }}>Keep it</button>
                <button
                  type="button"
                  onClick={async () => {
                    const id = forgetting;
                    const res = await fetch(`/display/stickers/${encodeURIComponent(id)}`, { method: "DELETE", cache: "no-store" }).catch(() => null);
                    if (!res?.ok) return setForgetFailed(true);
                    setForgetFailed(false);
                    setForgot((f) => [...f, id]);
                    setForgetting(null);
                  }}
                  className="min-h-11 rounded-xl px-5 text-[16px] font-semibold text-white"
                  style={{ background: "#8a3b12" }}
                >
                  Yes
                </button>
              </div>
            </div>
          </div>
        )}
        {items.map((item, i) => (
          <div
            key={item.key}
            id={anchor(i)}
            data-big={item.key}
            className={`absolute inset-0 z-[60] items-center justify-center rounded-[10px] ${open === item.key ? "flex" : "hidden target:flex"}`}
            style={{ background: theme.night ? "#000000a6" : "#2a1d1066" }}
          >
            <a
              href="#cork"
              aria-label={`Put ${item.name} back`}
              className="absolute inset-0"
              onClick={close}
            />
            <CloseX href="#cork" onClose={close} label={`Put ${item.name} back`} className="absolute right-3 top-3 z-[70]" style={{ background: theme.panel, borderColor: theme.line, color: theme.ink }} />
            <div className="board-zoom relative" style={{ height: "94%", aspectRatio: item.sticky ? "1.05" : "0.95", maxWidth: "94%", containerType: "size" }}>
              <a
                href="#cork"
                aria-label={`Put ${item.name} back`}
                className="absolute inset-0"
                onClick={close}
              />
              {face(item, i, true)}
            </div>
          </div>
        ))}
      </div>
      {showPictures && onCard && (
        <div className="flex min-h-0 flex-[1.3] px-4 pb-4 pt-2">
          <PictureCards data={data} cards={pictures} theme={theme} onAction={cardAct ?? onCard} mover={mover} shelfShown={!saver} />
        </div>
      )}
      </div>
    </>
  );
}

// "+ Add a to-do": pick whose sticky, type it, Save. A plain form, so it
// also works without scripts (the server adds it and reloads the board).
function AddTodo({ data, onAdd, theme, detailsRef, who, setWho, onToggle }: {
  data: DisplayData; onAdd: (memberId: string, text: string) => Promise<boolean>; theme: Theme;
  detailsRef: RefObject<HTMLDetailsElement | null>; who: string | null; setWho: (id: string) => void; onToggle: (open: boolean) => void;
}) {
  const people = data.members.filter((m) => m.does_chores !== false);
  const chosen = who ?? people[0]?.id ?? "";
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  if (!people.length) return null;
  return (
    <details ref={detailsRef} className="relative shrink-0" onToggle={(e) => onToggle(e.currentTarget.open)}>
      <summary className="flex min-h-11 cursor-pointer list-none items-center">
        <span className="whitespace-nowrap rounded-full border px-3 py-1 text-[14px] font-semibold min-[1100px]:text-[15px]" style={{ background: theme.panel, borderColor: theme.line }}>
          <span className="mr-0.5 text-[12px]" aria-hidden>+</span> Add a to-do
        </span>
      </summary>
      <form
        method="post"
        action="/display/chores"
        className="absolute left-0 z-[46] mt-2 w-[min(560px,88vw)] rounded-2xl border p-4 shadow-2xl"
        style={{ background: theme.panel, borderColor: theme.line, color: theme.ink }}
        onSubmit={async (e) => {
          e.preventDefault();
          const clean = text.split(/\s+/).join(" ").trim();
          if (!clean || busy) return;
          setBusy(true);
          const ok = await onAdd(chosen, clean);
          setBusy(false);
          setFailed(!ok);
          if (ok) {
            setText("");
            detailsRef.current?.removeAttribute("open");
          }
        }}
      >
        <CloseX onClose={() => detailsRef.current?.removeAttribute("open")} style={{ background: theme.panel, borderColor: theme.line, color: theme.ink }} />
        <fieldset className="flex flex-wrap gap-2 pr-14">
          <legend className="mb-2 text-[15px] font-semibold" style={{ color: theme.muted }}>Whose sticky?</legend>
          {people.map((p) => (
            <label key={p.id} className="cursor-pointer">
              <input type="radio" name="member_id" value={p.id} checked={chosen === p.id} onChange={() => setWho(p.id)} className="peer sr-only" />
              <span
                className="block rounded-full border-2 px-5 py-2.5 text-[18px] font-semibold"
                style={chosen === p.id ? { background: theme.ink, color: theme.panel, borderColor: theme.ink } : { borderColor: theme.line }}
              >
                {p.name}
              </span>
            </label>
          ))}
        </fieldset>
        <textarea
          name="text"
          required
          maxLength={120}
          rows={2}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="What needs doing?"
          className="mt-3 w-full resize-none rounded-xl border p-3 text-[22px]"
          style={{ background: theme.night ? "#00000033" : "#ffffff", borderColor: theme.line, color: theme.ink }}
        />
        <div className="mt-3 flex items-center justify-end gap-3">
          {failed && <span className="mr-auto text-[15px] font-semibold" style={{ color: theme.night ? "#f3b48c" : "#8a3b12" }}>Couldn&apos;t save, try again</span>}
          <button type="submit" disabled={busy} className="rounded-full px-6 py-3 text-[18px] font-semibold text-white" style={{ background: "#2f6b3a" }}>
            {busy ? "Saving…" : "Save"}
          </button>
        </div>
      </form>
    </details>
  );
}
