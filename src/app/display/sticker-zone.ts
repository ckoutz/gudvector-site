// The Day view's sticker zone: the empty top-right corner, from the top of the date
// strip down to the top of the person names, right of the date (with its Today pill
// and tags) and of where the last person's column starts. Measured from the live
// screen, so it fits whatever iPad or text size it's on. Stickers sit on top
// inside it, never outside, and the biggest one still fits.

// Room kept clear beside the date, Today pill and tags (px).
export const ZONE_GAP = 12;
// Between two stickers in their usual spots (px).
export const STICKER_GAP = 8;
// Kept clear for the + in the zone's top-right corner by a new sticker's usual spot (px).
export const PLUS_ROOM = 48;
// The smallest a sticker gets, and a new one's size: shares of the biggest that fits.
export const SMALLEST = 0.3;
export const USUAL_SIZE = 0.9;

// In the screen's own px; `scale` is how much the Text size setting zooms them
// (pointer moves come in zoomed px).
export type Zone = { left: number; top: number; width: number; height: number; scale: number };

// `box` holds the Day view; its header row is marked data-zone-header (the stickers'
// own corner inside it data-stickers, things there to keep clear data-zone-keep) and
// the person names row data-zone-floor.
export function measureZone(box: HTMLElement): Zone | null {
  const header = box.querySelector<HTMLElement>("[data-zone-header]");
  const floor = box.querySelector<HTMLElement>("[data-zone-floor]");
  if (!header || !floor) return null;
  const b = box.getBoundingClientRect();
  const scale = box.offsetWidth > 0 ? b.width / box.offsetWidth : 1;
  let left = 0;
  for (const el of header.querySelectorAll<HTMLElement>(":scope > :not([data-stickers]), [data-zone-keep]")) {
    const r = el.getBoundingClientRect();
    if (r.width > 0) left = Math.max(left, r.right - b.left + ZONE_GAP);
  }
  const last = floor.lastElementChild;
  if (last) left = Math.max(left, last.getBoundingClientRect().left - b.left);
  const top = header.getBoundingClientRect().top - b.top;
  const bottom = floor.getBoundingClientRect().top - b.top;
  return { left: left / scale, top: top / scale, width: Math.max(0, b.width - left) / scale, height: Math.max(0, bottom - top) / scale, scale };
}

// Where a sticker sits: its turned box (`box` px square) inside the zone, `x`/`y`
// 0-1 across the room left. The biggest fits the zone even when turned.
export function placeIn(zone: Zone, look: { turn: number; size: number; x?: number | null; y?: number | null }, usual: { x: number; y: number }) {
  const t = (look.turn * Math.PI) / 180;
  const k = Math.abs(Math.cos(t)) + Math.abs(Math.sin(t));
  const fit = Math.min(zone.width, zone.height);
  const px = Math.max(1, Math.min(look.size * fit, fit / k));
  const box = px * k;
  const x = look.x ?? usual.x, y = look.y ?? usual.y;
  return { px, box, fit, left: zone.left + x * Math.max(0, zone.width - box), top: zone.top + y * Math.max(0, zone.height - box) };
}

// A new sticker's spot: the first in the top-right corner beside the +, a second
// beside it, or below when there isn't room beside, or else at the zone's far left.
// The + (shown while the day has room for another) keeps its corner when there's room beside it.
export function usualSpot(zone: Zone, i: number, box: number, plus: boolean): { x: number; y: number } {
  const room = zone.width - box;
  const right = plus && zone.width >= box + PLUS_ROOM ? zone.width - PLUS_ROOM : zone.width;
  if (i === 0) return { x: room > 0 ? (right - box) / room : 0, y: 0 };
  if (right >= 2 * box + STICKER_GAP) return { x: room > 0 ? (right - 2 * box - STICKER_GAP) / room : 0, y: 0 };
  if (zone.height >= 2 * box + STICKER_GAP) return { x: room > 0 ? (right - box) / room : 0, y: 1 };
  return { x: 0, y: 0 };
}
