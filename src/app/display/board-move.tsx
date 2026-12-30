"use client";

import { type CSSProperties, type DragEvent, type MouseEvent, type PointerEvent, type RefObject, useEffect, useRef, useState } from "react";
import type { BoardBox } from "@/lib/household";
import { tapOnItem } from "./tap";

// Hold this long without moving to pick an item up; a plain tap still enlarges it.
const HOLD_MS = 500;
const SLOP_PX = 10;
const DROP_MS = 8_000;
const MIN = 0.06;
// Brought-to-front items stack above the rest of their group: unpinned at 20+
// stays under the Shelf (30) and pins, pins at 41+ under a picked-up item (45).
// Every item tapped to the front is remembered in order, so bringing one
// forward never sends another back.
const FRONT_MAX = 60;

type Boxes = Record<string, BoardBox>;
type Gesture = { key: string; mode: "wait" | "move" | "size"; x: number; y: number; start: BoardBox; square: boolean; moved: boolean; timer?: ReturnType<typeof setTimeout> };

const clamp = (n: number, lo: number, hi: number) => Math.min(Math.max(n, lo), hi);

export type Mover = {
  held: string | null;
  // Where an item sits now (left, top, width, height of the board), if it has been placed.
  box: (key: string) => BoardBox | undefined;
  free: boolean;
  item: (key: string, square: boolean) => {
    "data-move": string;
    onPointerDown: (e: PointerEvent<HTMLElement>) => void;
    onPointerMove: (e: PointerEvent<HTMLElement>) => void;
    onPointerUp: () => void;
    onPointerCancel: () => void;
    onClickCapture: (e: MouseEvent) => void;
    onContextMenu: (e: MouseEvent) => void;
    onDragStart: (e: DragEvent) => void;
    draggable: false;
  };
  handle: (key: string, square: boolean) => {
    onPointerDown: (e: PointerEvent<HTMLElement>) => void;
    onPointerMove: (e: PointerEvent<HTMLElement>) => void;
    onPointerUp: () => void;
    onPointerCancel: () => void;
  };
  place: (key: string, z: number) => CSSProperties | undefined;
  // Put a new item (a sticker) at a spot, or take one off; both are saved.
  add: (key: string, box: BoardBox) => void;
  remove: (key: string) => void;
  // Save the layout as it is now (after a sticker turns).
  save: () => void;
};

// Long-press to pick a card or sticky up, drag it, and resize it from its
// corner. Spots are fractions of the board, saved for every screen.
export function useBoardMove(
  boardRef: RefObject<HTMLElement | null>,
  saved: { boxes: Boxes; order?: string[] } | undefined,
  save: (boxes: Boxes, order: string[]) => Promise<boolean>,
): Mover {
  const savedKey = JSON.stringify(saved ?? {});
  const [prevKey, setPrevKey] = useState(savedKey);
  const [boxes, setBoxes] = useState<Boxes>(saved?.boxes ?? {});
  const [held, setHeld] = useState<string | null>(null);
  const g = useRef<Gesture | null>(null);
  const latest = useRef(boxes);
  const swallow = useRef(false);
  const [front, setFront] = useState<string[]>((saved?.order ?? []).slice(-FRONT_MAX));
  const frontNow = useRef(front);
  // Which items are pinned, as last placed, so each group counts only its own.
  const groups = useRef(new Map<string, boolean>());
  // While a change of ours is saving (and a moment after), a refresh that
  // left before it landed brings the old layout: skip that one.
  const [saving, setSaving] = useState(0);
  const paint = useRef(0);
  if (savedKey !== prevKey && !held) {
    setPrevKey(savedKey);
    if (!saving) {
      setBoxes(saved?.boxes ?? {});
      setFront((saved?.order ?? []).slice(-FRONT_MAX));
    }
  }
  useEffect(() => {
    frontNow.current = front;
  }, [front]);
  const keep = (next: Boxes, order: string[]) => {
    setSaving((n) => n + 1);
    void save(next, order).finally(() => setTimeout(() => setSaving((n) => n - 1), 5_000));
  };
  useEffect(() => {
    latest.current = boxes;
  }, [boxes]);

  // Put it down after a while untouched, or on a tap anywhere else.
  useEffect(() => {
    if (!held) return;
    // Not while it is being dragged or resized: that redraws nothing to restart this.
    const drop = () => {
      if (g.current && g.current.mode !== "wait") t = setTimeout(drop, DROP_MS);
      else setHeld(null);
    };
    let t = setTimeout(drop, DROP_MS);
    const away = (e: Event) => {
      if (!(e.target as Element | null)?.closest?.(`[data-move="${CSS.escape(held)}"]`)) setHeld(null);
    };
    document.addEventListener("pointerdown", away, true);
    return () => {
      clearTimeout(t);
      document.removeEventListener("pointerdown", away, true);
    };
  }, [held, boxes]);

  const frame = () => {
    const el = boardRef.current;
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { left: r.left + el.clientLeft, top: r.top + el.clientTop, width: el.clientWidth, height: el.clientHeight };
  };

  // Everything not yet moved keeps the spot it has now, so picking one up
  // (or adding a sticker) doesn't shuffle the rest.
  const snapshot = (): Boxes | null => {
    const f = frame();
    const el = boardRef.current;
    if (!f || !el || !f.width || !f.height) return null;
    // Only what is on the board now; spots of cards taken down are dropped.
    const next: Boxes = {};
    for (const node of el.querySelectorAll<HTMLElement>("[data-move]")) {
      const k = node.dataset.move!;
      const kept = latest.current[k];
      if (kept) {
        next[k] = kept;
        continue;
      }
      const r = node.getBoundingClientRect();
      next[k] = [clamp((r.left - f.left) / f.width, 0, 1), clamp((r.top - f.top) / f.height, 0, 1), clamp(r.width / f.width, MIN, 1), clamp(r.height / f.height, MIN, 1)];
    }
    return next;
  };

  const pickUp = (key: string) => {
    const next = snapshot();
    if (!next) return;
    latest.current = next;
    setBoxes(next);
    setHeld(key);
    swallow.current = true;
    if (g.current) {
      g.current.mode = "move";
      g.current.start = next[key];
      g.current.moved = true;
    }
  };

  const down = (key: string, square: boolean, mode: "move" | "size", e: PointerEvent<HTMLElement>) => {
    if (e.button !== 0) return;
    if (g.current?.timer) clearTimeout(g.current.timer);
    const start = latest.current[key];
    if (held === key && start) {
      e.stopPropagation();
      e.currentTarget.setPointerCapture?.(e.pointerId);
      g.current = { key, mode, x: e.clientX, y: e.clientY, start, square, moved: false };
      return;
    }
    if (mode === "size") return;
    g.current = { key, mode: "wait", x: e.clientX, y: e.clientY, start: start ?? [0, 0, MIN, MIN], square, moved: false };
    const target = e.currentTarget;
    const id = e.pointerId;
    g.current.timer = setTimeout(() => {
      if (g.current?.key !== key || g.current.mode !== "wait") return;
      try {
        target.setPointerCapture?.(id);
      } catch {}
      pickUp(key);
    }, HOLD_MS);
  };

  const move = (e: PointerEvent<HTMLElement>) => {
    const s = g.current;
    if (!s) return;
    const dx = e.clientX - s.x;
    const dy = e.clientY - s.y;
    if (s.mode === "wait") {
      if (Math.hypot(dx, dy) > SLOP_PX) {
        clearTimeout(s.timer);
        g.current = null;
      }
      return;
    }
    const f = frame();
    if (!f) return;
    e.preventDefault();
    const [l, t, w, h] = s.start;
    let box: BoardBox;
    if (s.mode === "move") {
      box = [clamp(l + dx / f.width, 0, 1 - w), clamp(t + dy / f.height, 0, 1 - h), w, h];
    } else {
      const nw = clamp(w + dx / f.width, MIN, 1 - l);
      const nh = s.square ? (nw * f.width) / f.height : h + dy / f.height;
      box = [l, t, nw, clamp(nh, MIN, 1 - t)];
    }
    s.moved = true;
    const next = { ...latest.current, [s.key]: box };
    latest.current = next;
    // While dragging, only the held item's style changes; the board redraws once on release.
    const el = boardRef.current?.querySelector<HTMLElement>(`[data-move="${CSS.escape(s.key)}"]`);
    if (!el) return setBoxes(next);
    cancelAnimationFrame(paint.current);
    paint.current = requestAnimationFrame(() => {
      Object.assign(el.style, { position: "absolute", left: `${box[0] * 100}%`, top: `${box[1] * 100}%`, width: `${box[2] * 100}%`, height: `${box[3] * 100}%` });
    });
  };

  // Partly under another card or sticky of its own group: some spot of it has
  // one on top. Pins always stay above the rest, so they do not count for those.
  const covered = (el: HTMLElement) => {
    const root = boardRef.current;
    if (!root) return false;
    const pinned = (n: Element) => Number(getComputedStyle(n).zIndex) >= 40;
    const mineIsPin = pinned(el);
    const r = el.getBoundingClientRect();
    const spots = [0.04, 0.27, 0.5, 0.73, 0.96];
    for (const fx of spots) {
      for (const fy of spots) {
        const stack = document.elementsFromPoint(r.left + r.width * fx, r.top + r.height * fy);
        const mine = stack.findIndex((n) => el.contains(n));
        if (mine < 0) continue;
        // Stickers sit on top as decoration; one over a card doesn't hide it from a tap.
        if (stack.slice(0, mine).some((n) => { const m = n.closest("[data-move]"); return m && m !== el && root.contains(m) && !m.hasAttribute("data-sticker") && pinned(m) === mineIsPin; })) return true;
      }
    }
    return false;
  };
  const raise = (key: string) => {
    const order = [...frontNow.current.filter((k) => k !== key), key].slice(-FRONT_MAX);
    frontNow.current = order;
    setFront(order);
    keep(latest.current, order);
  };

  const up = () => {
    const s = g.current;
    g.current = null;
    if (!s) return;
    clearTimeout(s.timer);
    if (s.mode !== "wait" && s.moved) {
      cancelAnimationFrame(paint.current);
      setBoxes(latest.current);
      keep(latest.current, frontNow.current);
    }
  };

  const change = (next: Boxes) => {
    latest.current = next;
    setBoxes(next);
    keep(next, frontNow.current);
  };

  return {
    held,
    box: (key) => boxes[key],
    free: Object.keys(boxes).length > 0,
    add: (key, box) => change({ ...(snapshot() ?? latest.current), [key]: box }),
    remove: (key) => {
      const next = { ...latest.current };
      delete next[key];
      if (held === key) setHeld(null);
      change(next);
    },
    save: () => keep(latest.current, frontNow.current),
    item: (key, square) => ({
      "data-move": key,
      onPointerDown: (e) => down(key, square, "move", e),
      onPointerMove: move,
      onPointerUp: up,
      onPointerCancel: up,
      onClickCapture: (e) => {
        const el = e.currentTarget as HTMLElement;
        // A tap on one of its own buttons (a chore line, +, Take down) does that, once the item is in front.
        const control = (e.target as Element).closest("button, input, label, summary");
        const own = !!control && el.contains(control);
        const action = tapOnItem({ justMoved: swallow.current, heldHere: held === key, onOwnControl: own, covered: () => covered(el) });
        if (action === "pass") return;
        e.preventDefault();
        e.stopPropagation();
        if (action === "swallow") swallow.current = false;
        // A tap anywhere on a partly covered item, its lines included, only brings
        // it to the front; the next tap checks off a line or enlarges it.
        else raise(key);
      },
      onContextMenu: (e) => e.preventDefault(),
      // A link or picture dragged by the browser would cancel the move.
      onDragStart: (e) => e.preventDefault(),
      draggable: false,
    }),
    handle: (key, square) => ({
      onPointerDown: (e) => down(key, square, "size", e),
      onPointerMove: move,
      onPointerUp: up,
      onPointerCancel: up,
    }),
    place: (key, z) => {
      const box = boxes[key];
      // Pinned or not is read from its spot now, so Pin and Unpin move it between groups.
      const rank = front.indexOf(key);
      const at = rank >= 0;
      // Front-most highest within its own group (pinned or not); far back in a
      // long list share the bottom of their band. An item not placed yet counts,
      // so a later-raised item is never below an earlier one.
      groups.current.set(key, z >= 40);
      const ahead = at ? front.slice(rank + 1).filter((k) => k in boxes && (groups.current.get(k) ?? z >= 40) === z >= 40).length : 0;
      // Unpinned: 28 is kept for a card nobody has moved yet, just under the front-most.
      const level = at ? (z >= 40 ? 44 - Math.min(ahead, 3) : ahead === 0 ? 29 : 27 - Math.min(ahead - 1, 7)) : z;
      const lift: CSSProperties = held === key ? { zIndex: 45, outline: "3px dashed #2f6b3a", outlineOffset: 4, touchAction: "none" } : { zIndex: level };
      const still: CSSProperties = { WebkitTouchCallout: "none", WebkitUserSelect: "none", userSelect: "none" };
      // Auto-placed items get their level too, so a pin under a pin still reads as covered.
      if (!box) return { ...still, ...lift };
      return { ...still, position: "absolute", left: `${box[0] * 100}%`, top: `${box[1] * 100}%`, width: `${box[2] * 100}%`, height: `${box[3] * 100}%`, ...lift };
    },
  };
}

// The corner square to drag while an item is picked up.
export function ResizeHandle(props: ReturnType<Mover["handle"]>) {
  return (
    <span
      {...props}
      aria-hidden
      className="absolute -bottom-3 -right-3 z-50 flex h-11 w-11 items-center justify-center rounded-full border-2 bg-white text-[18px] shadow-lg"
      style={{ borderColor: "#2f6b3a", color: "#2f6b3a", touchAction: "none" }}
    >
      ⤡
    </span>
  );
}
