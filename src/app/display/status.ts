// Status tags on the screen: each tag's ring colour (a lighter shade at
// night) and the see-through fill it puts on a day. One status is a flat
// tint; two are diagonal hatching of both; three or more are stripes of each.

import type { DisplayData, DisplayEvent } from "@/lib/household";
import type { StatusTag } from "@/lib/screen";

export const PALETTE_NIGHT: Record<string, string> = {
  "#d0612a": "#f0a06a", "#b8456b": "#e58aa8", "#6a4bc4": "#a58cf0", "#1d6b8f": "#6cc4dc",
  "#4b5563": "#9ca3af", "#2f7d4f": "#7fd19c", "#a16207": "#f0c060", "#0f766e": "#5fd4c4",
  "#7a2445": "#f08cae", "#7a4d10": "#e0b070",
};

export const shade = (color: string, night: boolean) => (night ? (PALETTE_NIGHT[color] ?? color) : color);

// Older GVAS sends no tags: Working and Vacation rings in rank order.
const LEGACY = ["#d0612a", "#b8456b", "#6a4bc4", "#1d6b8f", "#4b5563"];
export function tagsOf(data: DisplayData): StatusTag[] {
  if (data.tags) return data.tags;
  return data.rings.map((r, i) => ({
    id: `${r.member_id}:${r.block}`, name: r.block === "working" ? "Working" : "Vacation",
    trigger: r.block === "working" ? "Working" : "Vacation", member_id: r.member_id,
    color: LEGACY[i % LEGACY.length], enabled: true, away: r.block === "working",
  }));
}

// The tag an event carries (by id from GVAS, or by block on older data).
export function tagOf(data: DisplayData, e: DisplayEvent): StatusTag | null {
  const tags = tagsOf(data);
  if (e.tag !== undefined) return e.tag ? (tags.find((t) => t.id === e.tag) ?? null) : null;
  return e.block ? (tags.find((t) => t.id === `${e.member_id}:${e.block}`) ?? null) : null;
}

export function statusFill(colors: string[], night: boolean): string | undefined {
  if (!colors.length) return undefined;
  // About 18% by day and 28% at night, so text keeps its contrast.
  const alpha = night ? "47" : "2e";
  if (colors.length === 1) return `linear-gradient(${colors[0]}${alpha}, ${colors[0]}${alpha})`;
  const width = colors.length === 2 ? 9 : 7;
  const stops = colors.map((c, i) => `${c}${alpha} ${i * width}px ${(i + 1) * width}px`).join(", ");
  return `repeating-linear-gradient(135deg, ${stops})`;
}
