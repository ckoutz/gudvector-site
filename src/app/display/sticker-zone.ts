// The Day view's sticker zone: the day card's top-right corner, below the weather
// strip, right of the last person's name and down to the first schedule rows. Its
// sticker sits on top of whatever is there, never outside it, and the biggest
// fits. Measured from the live screen, so it fits any iPad or text size.

// Room kept clear right of the last person's name (px).
export const ZONE_GAP = 12;
// Inside the card's top edge (px).
export const ZONE_INSET = 8;
// How far it may hang past the card's right edge (px).
export const ZONE_OVERHANG = 16;
// The narrowest it gets (px): with less room right of the name (portrait), it
// reaches left over the end of the last person's header.
export const ZONE_MIN_WIDTH = 96;
// How far it reaches below the top of the schedule (px).
export const ZONE_DROP = 48;
// The smallest a sticker gets, and a new one's size: shares of the biggest that fits.
export const SMALLEST = 0.3;
export const USUAL_SIZE = 0.9;
// The + (44 px to tap) in the card's top-right corner, level with the names.
export const PLUS = 44;

// In the screen's own px; `scale` is how much the Text size setting zooms them
// (pointer moves come in zoomed px). `plus`: where the + goes on an empty day.
export type Zone = { left: number; top: number; width: number; height: number; scale: number; plus: { left: number; top: number } };

// Month and Week: a day box's sticker sits pinned to the box's top-right corner,
// at most a share of the box's width (its size is a share of that, as in the Day
// view), hanging partly out up and right, drawn behind every word in the boxes.
export const BOX_SIZE = { month: 0.8, week: 0.8 };
// The share of the sticker that may hang out of the box.
export const BOX_OVER = 1 / 3;
// How far it may reach past the calendar's own edges (px), so it's never cut off.
export const BOX_EDGE = 12;

export type Box = { width: number; scale: number; fit: number; right: number; up: number };

// `box` is the day box; the calendar around it is marked data-box-edge.
export function measureBox(box: HTMLElement, view: "month" | "week"): Box {
  const b = box.getBoundingClientRect();
  const scale = box.offsetWidth > 0 ? b.width / box.offsetWidth : 1;
  const edge = box.closest<HTMLElement>("[data-box-edge]")?.getBoundingClientRect();
  return {
    width: box.offsetWidth,
    scale,
    fit: BOX_SIZE[view] * box.offsetWidth,
    right: edge ? (edge.right - b.right) / scale + BOX_EDGE : BOX_EDGE,
    up: edge ? (b.top - edge.top) / scale + BOX_EDGE : BOX_EDGE,
  };
}

// Never smaller than this in a box (px), so it can still be tapped.
export const BOX_MIN = 44;

// How far it may be nudged from the corner, each way (a share of the box's biggest).
export const BOX_NUDGE = 0.3;
export const BOX_NUDGE_OUT = 1 / 2;

// The box's sticker sized (a share of the box's biggest), turned, pinned top-right
// and nudged, never further out than the corner allows. `roomUp`/`roomRight`: from
// the box's top and right to the calendar's edges, for handles kept inside it.
export function placeBox(box: Box, look: { turn: number; size: number; nx?: number | null; ny?: number | null }) {
  const t = (look.turn * Math.PI) / 180;
  const px = Math.max(Math.min(BOX_MIN, box.fit), look.size * box.fit);
  const size = px * (Math.abs(Math.cos(t)) + Math.abs(Math.sin(t)));
  const out = size * BOX_OVER;
  // Nudged up or right, it may hang out up to half, still not past the calendar's edges.
  const most = size * BOX_NUDGE_OUT;
  const nudge = (v: number | null | undefined) => Math.max(-BOX_NUDGE, Math.min(BOX_NUDGE, v ?? 0)) * box.fit;
  return {
    px,
    box: size,
    fit: box.fit,
    left: Math.min(box.width - size + Math.min(most, box.right), box.width - size + Math.min(out, box.right) + nudge(look.nx)),
    top: Math.max(-Math.min(most, box.up), -Math.min(out, box.up) + nudge(look.ny)),
    roomUp: box.up - BOX_EDGE,
    roomRight: box.right - BOX_EDGE,
  };
}

// `box` holds the Day view; inside it the day card is marked data-zone-card, its
// person names row data-zone-names and the schedule data-zone-grid.
export function measureZone(box: HTMLElement): Zone | null {
  const card = box.querySelector<HTMLElement>("[data-zone-card]");
  const names = box.querySelector<HTMLElement>("[data-zone-names]");
  const grid = box.querySelector<HTMLElement>("[data-zone-grid]");
  if (!card || !names || !grid) return null;
  const b = box.getBoundingClientRect();
  const scale = box.offsetWidth > 0 ? b.width / box.offsetWidth : 1;
  const c = card.getBoundingClientRect();
  const last = names.lastElementChild?.querySelector("a") ?? names.lastElementChild;
  const nameRight = last ? last.getBoundingClientRect().right : c.left;
  const right = c.right - b.left + ZONE_OVERHANG * scale;
  const left = Math.min(nameRight - b.left + ZONE_GAP * scale, right - ZONE_MIN_WIDTH * scale);
  const top = c.top - b.top + ZONE_INSET * scale;
  const bottom = grid.getBoundingClientRect().top - b.top + ZONE_DROP * scale;
  const n = names.getBoundingClientRect();
  return {
    left: left / scale,
    top: top / scale,
    width: Math.max(0, right - left) / scale,
    height: Math.max(0, bottom - top) / scale,
    scale,
    plus: { left: (c.right - b.left) / scale - PLUS - 4, top: (n.top - b.top) / scale },
  };
}

// Where a sticker sits: its turned box (`box` px square) inside the zone, `x`/`y`
// 0-1 across the room left (a new one: the top-right corner, the +'s place). The
// biggest fits the zone even when turned.
export function placeIn(zone: Zone, look: { turn: number; size: number; x?: number | null; y?: number | null }) {
  const t = (look.turn * Math.PI) / 180;
  const k = Math.abs(Math.cos(t)) + Math.abs(Math.sin(t));
  const fit = Math.min(zone.width, zone.height);
  const px = Math.max(1, Math.min(look.size * fit, fit / k));
  const box = px * k;
  const x = look.x ?? 1, y = look.y ?? 0;
  return { px, box, fit, left: zone.left + x * Math.max(0, zone.width - box), top: zone.top + y * Math.max(0, zone.height - box) };
}
