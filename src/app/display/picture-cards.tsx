"use client";

import { CloseX, RedX, xCorner } from "./close-x";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { CardAction, DisplayCard, DisplayData } from "@/lib/household";
import { type Mover, ResizeHandle } from "./board-move";
import type { Theme } from "./counter";

const NOTE_MS = 10_000;

// Stable "random" numbers from a card's id, so a card keeps its spot and tilt
// on every refresh.
function seeded(id: string, salt: number) {
  let h = 2166136261 ^ salt;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return ((h >>> 0) % 10000) / 10000;
}

const KIND_LABEL: Record<DisplayCard["kind"], string> = { photo: "Photo", invite: "Invitation", mail: "Mail", doc: "Document" };

export function Face({ card, big }: { card: DisplayCard; big: boolean }) {
  const polaroid = card.kind === "photo" && !card.paper;
  const tall = card.height > card.width;
  // Only photos get a frame; a card, invite or letter is pinned up as itself.
  const bare = card.has_image && (!!card.paper || card.kind !== "photo");
  return (
    <div
      className="relative flex h-full w-full flex-col"
      style={{
        background: bare ? "transparent" : polaroid ? "#fbfaf6" : "#fffdf8",
        padding: bare ? 0 : polaroid ? "5% 5% 0" : "4%",
        boxShadow: bare ? "none" : "0 1px 1px #0002, 0 6px 14px #0003",
      }}
    >
      {card.has_image ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={`/display/pictures/${encodeURIComponent(card.id)}/${big ? "large" : "small"}`}
          alt={card.title || KIND_LABEL[card.kind]}
          loading={big ? "lazy" : undefined}
          className="min-h-0 w-full flex-1"
          style={
            bare
              ? // The whole sheet always shows, even in a slot saved at another shape; the shadow follows the paper.
                { objectFit: "contain", filter: "drop-shadow(0 2px 2px #0004) drop-shadow(0 8px 10px #0003)" }
              : { objectFit: big ? "contain" : "cover", objectPosition: tall ? "center 30%" : "center", background: "#eee" }
          }
        />
      ) : (
        <div className="flex min-h-0 flex-1 items-center justify-center p-[6%] text-center" style={{ fontSize: big ? 28 : 15, color: "#2b2b2b", lineHeight: 1.25 }}>
          {card.note || card.title}
        </div>
      )}
      {polaroid ? <div aria-hidden style={{ height: big ? "9%" : "14%" }} /> : null}
    </div>
  );
}

function Fastener({ card }: { card: DisplayCard }) {
  if (card.pinned) {
    return <span aria-label="Pinned" className="absolute left-1/2 top-[-7px] z-10 h-[16px] w-[16px] -translate-x-1/2 rounded-full" style={{ background: "radial-gradient(circle at 35% 35%, #ff8a80, #c62828 60%, #7f1d1d)", boxShadow: "0 2px 3px #0006" }} />;
  }
  return seeded(card.id, 3) < 0.5 ? (
    <span aria-hidden className="absolute left-1/2 top-[-8px] z-10 h-[18px] w-[44%] -translate-x-1/2" style={{ background: "#f3ecd2cc", transform: `translateX(-50%) rotate(${(seeded(card.id, 4) - 0.5) * 10}deg)`, boxShadow: "0 1px 1px #0002" }} />
  ) : (
    <span aria-hidden className="absolute left-1/2 top-[-5px] z-10 h-[11px] w-[11px] -translate-x-1/2 rounded-full" style={{ background: "radial-gradient(circle at 35% 35%, #fff59d, #f9a825 60%, #8d6e00)", boxShadow: "0 2px 3px #0005" }} />
  );
}

// Picture cards on the cork board: a little crooked, overlapping, with a pin
// or tape; tap one to make it big, with Pin/Unpin and a red ✕ to take it down
// (to Recently removed, so no Yes). Plain links
// and forms, so it works without scripts too.
// A moved card sits where it was put, upright apart from its tilt.
function spotted(spot: CSSProperties | undefined, tilt: number, auto: CSSProperties): CSSProperties {
  return spot?.position ? { ...spot, transform: `rotate(${tilt}deg)` } : { ...auto, ...spot };
}

export function PictureCards({ cards, theme, onAction, mover, shelfShown = true }: {
  data: DisplayData;
  shelfShown?: boolean;
  mover?: Mover;
  cards: DisplayCard[];
  theme: Theme;
  onAction: (id: string, action: CardAction) => Promise<string | null>;
}) {
  const [open, setOpen] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  // The enlarged card showing its back (a flyer's other side).
  const [flipped, setFlipped] = useState<string | null>(null);
  // Notes on the wall screen go away by themselves after about 10 seconds.
  useEffect(() => {
    if (!message) return;
    const t = setTimeout(() => setMessage(null), NOTE_MS);
    return () => clearTimeout(t);
  }, [message]);
  const strip = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  useEffect(() => {
    const el = strip.current;
    if (!el) return;
    const watch = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  const board = cards.filter((c) => !c.on_shelf);
  const shelf = cards.filter((c) => c.on_shelf);
  const n = board.length;
  const cols = Math.max(1, Math.min(5, Math.ceil(n / 2)));
  const rowsN = n > cols ? 2 : 1;
  const act = async (card: DisplayCard, action: CardAction) => {
    const error = await onAction(card.id, action);
    setMessage(error);
    if (!error && action === "delete") setOpen(null);
  };
  const button: CSSProperties = { borderColor: "#0003", background: "#fffdf8", color: "#222" };
  const all = [...board, ...shelf];
  // A card nobody has moved yet sits just under the front-most moved item, so
  // a new picture never lands hidden under the rest, a tap still raises what
  // it covers above it, and the Shelf button (z-30) stays on top.
  const place = (key: string, pinned: boolean, i: number) => {
    const at = mover?.place(key, pinned ? 40 : 10 + Math.min(i, 9));
    return at?.position || pinned ? at : mover?.place(key, 28);
  };
  return (
    <div ref={strip} className={`${mover?.free ? "" : "relative "}min-h-0 flex-1`}>
      {board.map((card, i) => {
        const key = `c-${card.id}`;
        const col = i % cols;
        const row = Math.floor(i / cols);
        const ratio = card.has_image && card.width && card.height ? card.width / card.height : 0.85;
        const shape = card.kind === "photo" && !card.paper ? ratio / (1 + ratio * 0.28) : ratio;
        const left = (100 / cols) * (col + 0.5) + (seeded(card.id, 1) - 0.5) * 8;
        const top = (100 / rowsN) * row + seeded(card.id, 2) * 6;
        const tilt = (seeded(card.id, 5) - 0.5) * 12;
        // Half the card's width plus room for its tilt, so it stays inside the board.
        const tall = size ? (size.h / rowsN) * 0.92 : 0;
        const half = size ? Math.min((tall * shape) / 2, (size.w / cols) * 0.65) + tall * 0.06 : 0;
        return (
          <a
            key={card.id}
            href={`#card-${card.id}`}
            aria-label={`Make ${card.title || KIND_LABEL[card.kind]} big`}
            onClick={(e) => {
              e.preventDefault();
              setOpen(card.id);
              setMessage(null);
            }}
            className="absolute block"
            {...mover?.item(key, false)}
            style={spotted(place(key, card.pinned, i), tilt, {
              left: mover?.free || !size ? `${left}%` : `${Math.max(half, Math.min((size.w * left) / 100, size.w - half))}px`,
              top: `${top}%`,
              height: `${(100 / rowsN) * 0.92}%`,
              aspectRatio: `${shape}`,
              maxWidth: `${(100 / cols) * 1.3}%`,
              transform: `translateX(-50%) rotate(${tilt}deg)`,
              zIndex: card.pinned ? 40 : 10 + Math.min(i, 9),
            })}
          >
            <Fastener card={card} />
            <Face card={card} big={false} />
            {mover?.held === key && (
              <>
                <ResizeHandle {...mover.handle(key, false)} />
                <RedX
                  label={`Take down ${card.title || KIND_LABEL[card.kind]}`}
                  style={xCorner(mover.box(key))}
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    void act(card, "delete");
                  }}
                />
              </>
            )}
          </a>
        );
      })}
      {message && !open && (
        <p role="status" className="absolute bottom-1 left-1 right-28 z-30 rounded-2xl px-3 py-2 text-[15px] font-semibold" style={{ background: "#f6dcc8", color: "#8a3b12" }}>
          {message}
        </p>
      )}
      {shelfShown && shelf.length > 0 && (
        <details className="absolute bottom-1 right-1 z-30">
          <summary className="cursor-pointer list-none rounded-full border px-4 py-2 text-[16px] font-semibold" style={button}>Shelf ({shelf.length})</summary>
          <div className="absolute bottom-12 right-0 grid w-[min(560px,80vw)] grid-cols-3 gap-3 rounded-2xl border p-3 shadow-2xl" style={{ background: theme.panel, borderColor: theme.line }}>
            {shelf.map((card) => (
              <a key={card.id} href={`#card-${card.id}`} onClick={(e) => { e.preventDefault(); setOpen(card.id); }} className="block aspect-[4/5]">
                <Face card={card} big={false} />
              </a>
            ))}
          </div>
        </details>
      )}
      {all.map((card) => (
        <div
          key={card.id}
          id={`card-${card.id}`}
          className={`fixed inset-0 z-50 items-center justify-center ${open === card.id ? "flex" : "hidden target:flex"}`}
          style={{ background: theme.night ? "#000000c0" : "#2a1d1088" }}
        >
          <a href="#cork" aria-label="Put it back" className="absolute inset-0" onClick={(e) => { if (!window.location.hash) e.preventDefault(); setOpen(null); setFlipped(null); }} />
          <CloseX href="#cork" label="Put it back" className="absolute right-4 top-4 z-20" onClose={(e) => { if (!window.location.hash) e.preventDefault(); setOpen(null); setFlipped(null); }} />
          <div className="relative flex h-[86%] max-w-[92%] flex-col items-center gap-3" style={{ aspectRatio: card.has_image && card.width ? `${card.width} / ${card.height + card.width * 0.18}` : "0.8" }}>
            {card.back ? (
              // Tap to flip it over; without scripts, "Show back" opens the back.
              <button type="button" aria-label={flipped === card.id ? "Show the front" : "Show the back"} onClick={() => setFlipped(flipped === card.id ? null : card.id)} className="relative block min-h-0 w-full flex-1" style={{ perspective: 1800 }}>
                <span className="absolute inset-0 block" style={{ transformStyle: "preserve-3d", transition: "transform 0.6s ease", transform: flipped === card.id ? "rotateY(180deg)" : "none" }}>
                  <span className="absolute inset-0 block" style={{ backfaceVisibility: "hidden" }}>
                    <Fastener card={card} />
                    <Face card={card} big />
                  </span>
                  <span className="absolute inset-0 block" style={{ backfaceVisibility: "hidden", transform: "rotateY(180deg)" }}>
                    <Face card={{ ...card, id: card.back, has_image: true }} big />
                  </span>
                </span>
              </button>
            ) : (
              <a href="#cork" aria-label="Put it back" className="relative block min-h-0 w-full flex-1" onClick={(e) => { if (!window.location.hash) e.preventDefault(); setOpen(null); }}>
                <Fastener card={card} />
                <Face card={card} big />
              </a>
            )}
            <div className="flex flex-wrap items-center justify-center gap-2">
              {card.back && (
                <a href={`#card-${card.id}-back`} onClick={(e) => { e.preventDefault(); setFlipped(flipped === card.id ? null : card.id); }} className="rounded-full border-2 px-6 py-3 text-[18px] font-semibold" style={button}>
                  {flipped === card.id ? "Show front" : "Show back"}
                </a>
              )}
              {message && open === card.id && <span role="status" className="rounded-full px-3 py-2 text-[15px] font-semibold" style={{ background: "#f6dcc8", color: "#8a3b12" }}>{message}</span>}
              <form method="post" action={`/display/pictures/${encodeURIComponent(card.id)}/${card.pinned ? "unpin" : "pin"}`} onSubmit={(e) => { e.preventDefault(); act(card, card.pinned ? "unpin" : "pin"); }}>
                <button type="submit" className="rounded-full border-2 px-6 py-3 text-[18px] font-semibold" style={button}>{card.pinned ? "Unpin" : "Pin"}</button>
              </form>
              <form method="post" action={`/display/pictures/${encodeURIComponent(card.id)}/${card.on_shelf ? "board" : "shelve"}`} onSubmit={(e) => { e.preventDefault(); void act(card, card.on_shelf ? "board" : "shelve"); }}>
                <button type="submit" className="rounded-full border-2 px-6 py-3 text-[18px] font-semibold" style={button}>{card.on_shelf ? "Put on board" : "Move to shelf"}</button>
              </form>
            </div>
            <form method="post" action={`/display/pictures/${encodeURIComponent(card.id)}/delete`} onSubmit={(e) => { e.preventDefault(); void act(card, "delete"); }} className="contents">
              <RedX submit label={`Take down ${card.title || KIND_LABEL[card.kind]}`} style={{ left: -22, top: -22 }} />
            </form>
          </div>
        </div>
      ))}
      {all.filter((card) => card.back).map((card) => (
        // Without scripts: the back on its own, with the way to the front.
        <div key={`${card.id}-back`} id={`card-${card.id}-back`} className="fixed inset-0 z-50 hidden items-center justify-center target:flex" style={{ background: theme.night ? "#000000c0" : "#2a1d1088" }}>
          <a href="#cork" aria-label="Put it back" className="absolute inset-0" />
          <CloseX href="#cork" label="Put it back" className="absolute right-4 top-4 z-20" />
          <div className="relative flex h-[86%] max-w-[92%] flex-col items-center gap-3" style={{ aspectRatio: card.width ? `${card.width} / ${card.height + card.width * 0.18}` : "0.8" }}>
            <div className="relative block min-h-0 w-full flex-1">
              <Face card={{ ...card, id: card.back as string, has_image: true }} big />
            </div>
            <a href={`#card-${card.id}`} className="rounded-full border-2 px-6 py-3 text-[18px] font-semibold" style={button}>Show front</a>
          </div>
        </div>
      ))}
    </div>
  );
}
