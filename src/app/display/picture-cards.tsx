"use client";

import { useState, type CSSProperties } from "react";
import type { CardAction, DisplayCard, DisplayData } from "@/lib/household";
import type { Theme } from "./counter";

// Stable "random" numbers from a card's id, so a card keeps its spot and tilt
// on every refresh.
function seeded(id: string, salt: number) {
  let h = 2166136261 ^ salt;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return ((h >>> 0) % 10000) / 10000;
}

const KIND_LABEL: Record<DisplayCard["kind"], string> = { photo: "Photo", invite: "Invitation", mail: "Mail", doc: "Document" };

function Face({ card, data, big }: { card: DisplayCard; data: DisplayData; big: boolean }) {
  const who = data.members.find((m) => m.id === card.member_id);
  const polaroid = card.kind === "photo";
  const tall = card.height > card.width;
  return (
    <div
      className="relative flex h-full w-full flex-col"
      style={{
        background: polaroid ? "#fbfaf6" : "#fffdf8",
        padding: polaroid ? "5% 5% 0" : "4%",
        boxShadow: "0 1px 1px #0002, 0 6px 14px #0003",
      }}
    >
      {card.has_image ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={`/display/pictures/${encodeURIComponent(card.id)}/${big ? "large" : "small"}`}
          alt={card.title || KIND_LABEL[card.kind]}
          loading="lazy"
          className="min-h-0 w-full flex-1"
          style={{ objectFit: big ? "contain" : "cover", objectPosition: tall ? "center 30%" : "center", background: "#eee" }}
        />
      ) : (
        <div className="flex min-h-0 flex-1 items-center justify-center p-[6%] text-center" style={{ fontSize: big ? 28 : 15, color: "#2b2b2b", lineHeight: 1.25 }}>
          {card.note || card.title}
        </div>
      )}
      <div className="truncate px-1 text-center" style={{ fontFamily: polaroid ? "'Bradley Hand', 'Segoe Print', cursive" : "inherit", fontSize: big ? 24 : 13, color: "#333", padding: polaroid ? "6% 2% 7%" : "3% 2% 0" }}>
        {card.title || KIND_LABEL[card.kind]}
        {who && !who.is_group ? <span style={{ color: who.color ?? undefined }}> · {who.name}</span> : null}
      </div>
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
// or tape; tap one to make it big, with Pin/Unpin and Take down. Plain links
// and forms, so it works without scripts too.
export function PictureCards({ data, cards, theme, onAction }: {
  data: DisplayData;
  cards: DisplayCard[];
  theme: Theme;
  onAction: (id: string, action: CardAction) => Promise<string | null>;
}) {
  const [open, setOpen] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [undo, setUndo] = useState<DisplayCard | null>(null);
  const board = cards.filter((c) => !c.on_shelf);
  const shelf = cards.filter((c) => c.on_shelf);
  const n = board.length;
  const cols = Math.max(1, Math.min(5, Math.ceil(n / 2)));
  const rowsN = n > cols ? 2 : 1;
  const act = async (card: DisplayCard, action: CardAction) => {
    const error = await onAction(card.id, action);
    setMessage(error);
    if (!error && action === "delete") {
      setUndo(card);
      setOpen(null);
    }
    if (!error && action === "undelete") setUndo(null);
    setConfirm(false);
  };
  const button: CSSProperties = { borderColor: "#0003", background: "#fffdf8", color: "#222" };
  const all = [...board, ...shelf];
  return (
    <div className="relative min-h-0 flex-1">
      {board.map((card, i) => {
        const col = i % cols;
        const row = Math.floor(i / cols);
        const ratio = card.has_image && card.width && card.height ? card.width / card.height : 0.85;
        const shape = card.kind === "photo" ? ratio / (1 + ratio * 0.28) : ratio;
        const left = (100 / cols) * (col + 0.5) + (seeded(card.id, 1) - 0.5) * 8;
        const top = (100 / rowsN) * row + seeded(card.id, 2) * 6;
        const tilt = (seeded(card.id, 5) - 0.5) * 12;
        return (
          <a
            key={card.id}
            href={`#card-${card.id}`}
            aria-label={`Make ${card.title || KIND_LABEL[card.kind]} big`}
            onClick={(e) => {
              e.preventDefault();
              setOpen(card.id);
              setConfirm(false);
              setMessage(null);
            }}
            className="absolute block"
            style={{
              left: `${left}%`,
              top: `${top}%`,
              height: `${(100 / rowsN) * 0.92}%`,
              aspectRatio: `${shape}`,
              maxWidth: `${(100 / cols) * 1.3}%`,
              transform: `translateX(-50%) rotate(${tilt}deg)`,
              zIndex: card.pinned ? 40 : 10 + i,
            }}
          >
            <Fastener card={card} />
            <Face card={card} data={data} big={false} />
          </a>
        );
      })}
      {shelf.length > 0 && (
        <details className="absolute bottom-1 right-1 z-30">
          <summary className="cursor-pointer list-none rounded-full border px-4 py-2 text-[16px] font-semibold" style={button}>Shelf ({shelf.length})</summary>
          <div className="absolute bottom-12 right-0 grid w-[min(560px,80vw)] grid-cols-3 gap-3 rounded-2xl border p-3 shadow-2xl" style={{ background: theme.panel, borderColor: theme.line }}>
            {shelf.map((card) => (
              <a key={card.id} href={`#card-${card.id}`} onClick={(e) => { e.preventDefault(); setOpen(card.id); }} className="block aspect-[4/5]">
                <Face card={card} data={data} big={false} />
              </a>
            ))}
          </div>
        </details>
      )}
      {undo && (
        <div role="status" className="absolute bottom-1 left-1 z-30 flex items-center gap-3 rounded-2xl border px-3 py-2 shadow-xl" style={{ background: theme.panel, borderColor: theme.line, color: theme.ink }}>
          <span className="text-[16px]">Took down {undo.title || "the card"}.</span>
          <button type="button" onClick={() => act(undo, "undelete")} className="rounded-full px-4 py-2 text-[16px] font-semibold text-white" style={{ background: "#2f6b3a" }}>Undo</button>
        </div>
      )}
      {all.map((card) => (
        <div
          key={card.id}
          id={`card-${card.id}`}
          className={`fixed inset-0 z-50 items-center justify-center ${open === card.id ? "flex" : "hidden target:flex"}`}
          style={{ background: theme.night ? "#000000c0" : "#2a1d1088" }}
        >
          <a href="#cork" aria-label="Put it back" className="absolute inset-0" onClick={(e) => { if (!window.location.hash) e.preventDefault(); setOpen(null); }} />
          <div className="relative flex h-[86%] max-w-[92%] flex-col items-center gap-3" style={{ aspectRatio: card.has_image && card.width ? `${card.width} / ${card.height + card.width * 0.18}` : "0.8" }}>
            <a href="#cork" aria-label="Put it back" className="relative block min-h-0 w-full flex-1" onClick={(e) => { if (!window.location.hash) e.preventDefault(); setOpen(null); }}>
              <Fastener card={card} />
              <Face card={card} data={data} big />
            </a>
            <div className="flex flex-wrap items-center justify-center gap-2">
              {message && open === card.id && <span role="status" className="rounded-full px-3 py-2 text-[15px] font-semibold" style={{ background: "#f6dcc8", color: "#8a3b12" }}>{message}</span>}
              <form method="post" action={`/display/pictures/${encodeURIComponent(card.id)}/${card.pinned ? "unpin" : "pin"}`} onSubmit={(e) => { e.preventDefault(); act(card, card.pinned ? "unpin" : "pin"); }}>
                <button type="submit" className="rounded-full border-2 px-6 py-3 text-[18px] font-semibold" style={button}>{card.pinned ? "Unpin" : "Pin"}</button>
              </form>
              {confirm && open === card.id ? (
                <>
                  <span className="text-[18px] font-semibold" style={{ color: "#fff" }}>Take it down?</span>
                  <button type="button" onClick={() => act(card, "delete")} className="rounded-full px-6 py-3 text-[18px] font-semibold text-white" style={{ background: "#9b2c2c" }}>Yes</button>
                  <button type="button" onClick={() => setConfirm(false)} className="rounded-full border-2 px-6 py-3 text-[18px]" style={button}>No</button>
                </>
              ) : (
                <details className="contents">
                  <summary className="cursor-pointer list-none rounded-full border-2 px-6 py-3 text-[18px]" style={button} onClick={(e) => { e.preventDefault(); setConfirm(true); }}>Take down</summary>
                  <form method="post" action={`/display/pictures/${encodeURIComponent(card.id)}/delete`} className="inline">
                    <button type="submit" className="rounded-full px-6 py-3 text-[18px] font-semibold text-white" style={{ background: "#9b2c2c" }}>Yes, take it down</button>
                  </form>
                </details>
              )}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
