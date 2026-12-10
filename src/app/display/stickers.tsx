import { type CSSProperties, useEffect, useRef } from "react";
import { demoName } from "@/lib/demo";

// Pinboard stickers: original drawings made in code (no outside artwork),
// each a small SVG in a 100×100 box. An unknown kind is an emoji sent by text.

type Art = { name: string; svg: string };

const ART: Record<string, Art> = {
  tree: { name: "Tree", svg: `<path d="M50 6 L80 44 H64 L86 72 H58 V88 H42 V72 H14 L36 44 H20 Z" fill="#2f7d3b"/><rect x="44" y="72" width="12" height="18" fill="#7a4b21"/><circle cx="40" cy="40" r="4" fill="#e23b3b"/><circle cx="60" cy="56" r="4" fill="#f2c230"/><circle cx="36" cy="64" r="4" fill="#3b7de2"/><path d="M50 2 l3 7 7 0-6 4 2 7-6-4-6 4 2-7-6-4 7 0z" fill="#f2c230"/>` },
  wreath: { name: "Wreath", svg: `<circle cx="50" cy="50" r="32" fill="none" stroke="#2f7d3b" stroke-width="16"/><circle cx="50" cy="50" r="32" fill="none" stroke="#3f9a4c" stroke-width="5" stroke-dasharray="6 9"/><path d="M50 78 l-14 12 4-16z M50 78 l14 12-4-16z" fill="#d42b2b"/><circle cx="50" cy="78" r="6" fill="#d42b2b"/><circle cx="30" cy="34" r="3.5" fill="#d42b2b"/><circle cx="72" cy="40" r="3.5" fill="#d42b2b"/>` },
  gift: { name: "Gift", svg: `<rect x="16" y="40" width="68" height="50" rx="4" fill="#d42b2b"/><rect x="12" y="30" width="76" height="16" rx="3" fill="#e84a4a"/><rect x="44" y="30" width="12" height="60" fill="#f2c230"/><path d="M50 30 C36 10 22 22 34 30 Z M50 30 C64 10 78 22 66 30 Z" fill="#f2c230"/>` },
  "candy-cane": { name: "Candy cane", svg: `<path d="M62 92 V36 a16 16 0 0 0-32 0" fill="none" stroke="#ffffff" stroke-width="13" stroke-linecap="round"/><path d="M62 92 V36 a16 16 0 0 0-32 0" fill="none" stroke="#d42b2b" stroke-width="13" stroke-linecap="round" stroke-dasharray="7 7"/>` },
  ornament: { name: "Ornament", svg: `<rect x="42" y="10" width="16" height="12" rx="2" fill="#c9a54a"/><path d="M50 4 a5 5 0 1 1 0.1 0" fill="none" stroke="#8a7a5c" stroke-width="2"/><circle cx="50" cy="56" r="34" fill="#2c5fb8"/><path d="M18 50 Q50 36 82 50 M17 62 Q50 76 83 62" stroke="#f2c230" stroke-width="5" fill="none"/><circle cx="38" cy="44" r="6" fill="#ffffff" opacity=".45"/>` },
  stocking: { name: "Stocking", svg: `<path d="M34 10 H66 V58 L72 66 Q80 82 64 88 L34 92 Q16 92 20 76 Q24 66 34 62 Z" fill="#d42b2b"/><rect x="30" y="8" width="40" height="16" rx="4" fill="#f4f1ea"/><circle cx="46" cy="50" r="3" fill="#f4f1ea"/><circle cx="56" cy="38" r="3" fill="#f4f1ea"/>` },
  snowflake: { name: "Snowflake", svg: `<g stroke="#4aa3df" stroke-width="6" stroke-linecap="round"><path d="M50 8 V92 M14 29 L86 71 M14 71 L86 29"/><path d="M50 22 l-8-8 M50 22 l8-8 M50 78 l-8 8 M50 78 l8 8"/></g>` },
  star: { name: "Gold star", svg: `<path d="M50 6 L62 38 L96 38 L68 58 L78 92 L50 72 L22 92 L32 58 L4 38 L38 38 Z" fill="#f2c230" stroke="#c9952a" stroke-width="3" stroke-linejoin="round"/>` },
  holly: { name: "Holly", svg: `<path d="M48 54 C30 30 10 44 6 34 C14 48 8 60 20 66 C30 58 40 62 48 54 Z" fill="#2f7d3b"/><path d="M52 54 C70 30 90 44 94 34 C86 48 92 60 80 66 C70 58 60 62 52 54 Z" fill="#3f9a4c"/><circle cx="44" cy="60" r="8" fill="#d42b2b"/><circle cx="56" cy="62" r="8" fill="#e23b3b"/><circle cx="50" cy="50" r="8" fill="#c22020"/>` },
  "santa-hat": { name: "Santa hat", svg: `<path d="M16 76 Q30 20 64 16 Q84 18 86 44 L78 48 Q72 34 62 34 Q50 40 48 76 Z" fill="#d42b2b"/><rect x="10" y="70" width="64" height="18" rx="9" fill="#f4f1ea"/><circle cx="82" cy="50" r="10" fill="#f4f1ea"/>` },
  snowman: { name: "Snowman", svg: `<circle cx="50" cy="68" r="24" fill="#f4f6fa" stroke="#c9d3e0" stroke-width="2"/><circle cx="50" cy="32" r="16" fill="#f4f6fa" stroke="#c9d3e0" stroke-width="2"/><circle cx="44" cy="29" r="2.5" fill="#222"/><circle cx="56" cy="29" r="2.5" fill="#222"/><path d="M50 34 l10 3-10 2z" fill="#f08a24"/><rect x="34" y="44" width="32" height="6" rx="3" fill="#d42b2b"/>` },
  mitten: { name: "Mitten", svg: `<path d="M34 86 V40 Q34 14 54 14 Q72 14 72 40 V54 L80 46 Q90 42 88 56 L72 76 V86 Z" fill="#3b7de2"/><rect x="30" y="78" width="46" height="14" rx="4" fill="#f4f1ea"/><path d="M40 40 h24 M40 52 h24" stroke="#ffffff" stroke-width="4" stroke-dasharray="4 4"/>` },
  fireworks: { name: "Fireworks", svg: `<g stroke-width="5" stroke-linecap="round"><path d="M50 50 L50 14 M50 50 L82 34 M50 50 L78 76 M50 50 L22 76 M50 50 L18 34" stroke="#f2c230"/><path d="M50 50 L68 18 M50 50 L86 56 M50 50 L50 88 M50 50 L14 56 M50 50 L32 18" stroke="#e84a8a"/></g><circle cx="50" cy="50" r="6" fill="#ffffff"/>` },
  heart: { name: "Heart", svg: `<path d="M50 88 C20 64 6 48 10 30 C14 14 36 10 50 28 C64 10 86 14 90 30 C94 48 80 64 50 88 Z" fill="#e23b5b"/><path d="M28 30 q4-8 12-6" stroke="#ffffff" stroke-width="4" fill="none" opacity=".6" stroke-linecap="round"/>` },
  shamrock: { name: "Shamrock", svg: `<g fill="#2f9a45"><circle cx="50" cy="30" r="16"/><circle cx="31" cy="54" r="16"/><circle cx="69" cy="54" r="16"/></g><path d="M50 52 Q54 76 66 92" stroke="#2f7d3b" stroke-width="6" fill="none" stroke-linecap="round"/>` },
  egg: { name: "Easter egg", svg: `<path d="M50 6 C76 6 88 50 86 64 C84 84 68 94 50 94 C32 94 16 84 14 64 C12 50 24 6 50 6 Z" fill="#a8d8f0"/><path d="M15 50 Q32 40 50 50 T86 50" stroke="#e84a8a" stroke-width="6" fill="none"/><path d="M14 68 Q32 58 50 68 T86 68" stroke="#f2c230" stroke-width="6" fill="none"/><circle cx="40" cy="30" r="4" fill="#ffffff"/><circle cx="60" cy="28" r="4" fill="#ffffff"/>` },
  flower: { name: "Flower", svg: `<g fill="#f48fb1"><circle cx="50" cy="26" r="15"/><circle cx="73" cy="44" r="15"/><circle cx="64" cy="70" r="15"/><circle cx="36" cy="70" r="15"/><circle cx="27" cy="44" r="15"/></g><circle cx="50" cy="50" r="12" fill="#f2c230"/>` },
  tulip: { name: "Tulip", svg: `<path d="M50 54 V94" stroke="#2f7d3b" stroke-width="6"/><path d="M50 80 Q30 70 26 56 Q42 60 50 74" fill="#3f9a4c"/><path d="M30 18 L40 30 L50 14 L60 30 L70 18 Q74 50 50 56 Q26 50 30 18 Z" fill="#e8483b"/>` },
  sun: { name: "Sun", svg: `<g stroke="#f2a630" stroke-width="7" stroke-linecap="round"><path d="M50 4 V16 M50 84 V96 M4 50 H16 M84 50 H96 M17 17 L26 26 M74 74 L83 83 M17 83 L26 74 M74 26 L83 17"/></g><circle cx="50" cy="50" r="24" fill="#f7c948"/><path d="M40 54 Q50 62 60 54" stroke="#7a4b12" stroke-width="3" fill="none" stroke-linecap="round"/><circle cx="42" cy="46" r="2.5" fill="#7a4b12"/><circle cx="58" cy="46" r="2.5" fill="#7a4b12"/>` },
  flag: { name: "Flag", svg: `<rect x="10" y="20" width="80" height="56" fill="#ffffff" stroke="#d6d3cc"/><g fill="#c8102e"><rect x="10" y="20" width="80" height="8"/><rect x="10" y="36" width="80" height="8"/><rect x="10" y="52" width="80" height="8"/><rect x="10" y="68" width="80" height="8"/></g><rect x="10" y="20" width="36" height="32" fill="#1d3b8f"/><g fill="#ffffff"><circle cx="18" cy="28" r="2"/><circle cx="28" cy="28" r="2"/><circle cx="38" cy="28" r="2"/><circle cx="23" cy="36" r="2"/><circle cx="33" cy="36" r="2"/><circle cx="18" cy="44" r="2"/><circle cx="28" cy="44" r="2"/><circle cx="38" cy="44" r="2"/></g>` },
  leaf: { name: "Fall leaf", svg: `<path d="M50 92 V52" stroke="#7a4b21" stroke-width="5"/><path d="M50 8 L60 28 L78 20 L72 40 L92 44 L74 56 L82 72 L60 66 L50 80 L40 66 L18 72 L26 56 L8 44 L28 40 L22 20 L40 28 Z" fill="#e0742a"/><path d="M50 20 V76 M50 48 L70 36 M50 48 L30 36" stroke="#b5521a" stroke-width="3" fill="none"/>` },
  pumpkin: { name: "Pumpkin", svg: `<path d="M50 24 q2-12 10-16" stroke="#4d7a2a" stroke-width="6" fill="none" stroke-linecap="round"/><ellipse cx="34" cy="58" rx="22" ry="30" fill="#e8742a"/><ellipse cx="66" cy="58" rx="22" ry="30" fill="#e8742a"/><ellipse cx="50" cy="58" rx="18" ry="32" fill="#f08a34"/>` },
  turkey: { name: "Turkey", svg: `<g><circle cx="50" cy="50" r="40" fill="#c0392b"/><circle cx="50" cy="50" r="32" fill="#e67e22"/><circle cx="50" cy="50" r="24" fill="#f2c230"/></g><ellipse cx="50" cy="62" rx="18" ry="22" fill="#8b5a2b"/><circle cx="50" cy="38" r="11" fill="#8b5a2b"/><circle cx="46" cy="36" r="2" fill="#fff"/><circle cx="54" cy="36" r="2" fill="#fff"/><path d="M47 42 l3 5 3-5z" fill="#f2a630"/><path d="M52 44 q4 4 1 9" stroke="#d42b2b" stroke-width="3" fill="none"/>` },
  "washi-pink": { name: "Washi tape (pink)", svg: `<path d="M4 38 L8 34 L4 30 L96 30 L92 34 L96 38 L92 42 L96 46 L96 70 L4 70 L8 66 L4 62 Z" fill="#f6b8c8" opacity=".9"/><g fill="#ffffff" opacity=".7"><circle cx="20" cy="50" r="4"/><circle cx="40" cy="50" r="4"/><circle cx="60" cy="50" r="4"/><circle cx="80" cy="50" r="4"/></g>` },
  "washi-mint": { name: "Washi tape (mint)", svg: `<path d="M4 34 L8 30 L96 30 L92 34 L96 38 L96 70 L92 66 L96 62 L4 70 L8 66 L4 62 Z" fill="#a8e0cc" opacity=".9"/><path d="M14 30 L30 70 M34 30 L50 70 M54 30 L70 70 M74 30 L90 70" stroke="#ffffff" stroke-width="5" opacity=".6"/>` },
  "washi-gold": { name: "Washi tape (gold)", svg: `<path d="M4 30 L96 30 L92 40 L96 50 L92 60 L96 70 L4 70 L8 60 L4 50 L8 40 Z" fill="#f2d48a" opacity=".92"/><path d="M4 42 H96 M4 58 H96" stroke="#c9a54a" stroke-width="3" stroke-dasharray="6 6"/>` },
  balloon: { name: "Balloon", svg: `<ellipse cx="50" cy="38" rx="28" ry="34" fill="#e84a4a"/><path d="M46 72 l4-6 4 6z" fill="#c23030"/><path d="M50 72 q-8 10 2 18 q8 6 -2 10" stroke="#8a7a5c" stroke-width="2" fill="none"/><ellipse cx="40" cy="26" rx="6" ry="10" fill="#ffffff" opacity=".4"/>` },
  cake: { name: "Birthday cake", svg: `<rect x="10" y="84" width="80" height="6" rx="3" fill="#d6d3cc"/><rect x="18" y="50" width="64" height="35" rx="6" fill="#f6c7d3"/><rect x="18" y="66" width="64" height="7" fill="#e86a8e"/><path d="M18 56 q8 9 16 0 t16 0 t16 0 t16 0 V50 H18 Z" fill="#ffffff"/><rect x="32" y="30" width="6" height="20" rx="2" fill="#5aa9e6"/><rect x="47" y="26" width="6" height="24" rx="2" fill="#f2c230"/><rect x="62" y="30" width="6" height="20" rx="2" fill="#7bc67b"/><path d="M35 20 q5 6 0 9 q-5-3 0-9z M50 16 q5 6 0 9 q-5-3 0-9z M65 20 q5 6 0 9 q-5-3 0-9z" fill="#f08a24"/>` },
  "pin-flag": { name: "Pin flag", svg: `<path d="M30 94 V12" stroke="#5c5446" stroke-width="5" stroke-linecap="round"/><path d="M32 14 L84 28 L32 44 Z" fill="#2f9a8a"/><circle cx="30" cy="12" r="6" fill="#e84a4a"/>` },
};

// Built-in sets, by season; the tray shows the season's set first.
const SETS: { name: string; kinds: string[]; from: string; to: string }[] = [
  { name: "Christmas", kinds: ["tree", "wreath", "gift", "candy-cane", "ornament", "stocking", "snowflake", "star", "holly", "santa-hat"], from: "11-24", to: "12-31" },
  { name: "Thanksgiving", kinds: ["turkey", "leaf", "pumpkin"], from: "11-01", to: "11-28" },
  { name: "New Year", kinds: ["fireworks", "star", "balloon"], from: "12-26", to: "01-07" },
  { name: "Winter", kinds: ["snowman", "mitten", "snowflake"], from: "01-01", to: "02-28" },
  { name: "Valentine's", kinds: ["heart", "flower", "washi-pink"], from: "02-01", to: "02-14" },
  { name: "St. Patrick's", kinds: ["shamrock", "washi-mint"], from: "03-01", to: "03-17" },
  { name: "Spring", kinds: ["egg", "flower", "tulip"], from: "03-18", to: "05-31" },
  { name: "Summer", kinds: ["sun", "flag", "balloon"], from: "06-01", to: "08-31" },
  { name: "Fall", kinds: ["leaf", "pumpkin"], from: "09-01", to: "10-31" },
];
const EVERYDAY = ["star", "heart", "cake", "washi-pink", "washi-mint", "washi-gold", "balloon", "pin-flag", "flower", "sun"];

const within = (md: string, from: string, to: string) => (from <= to ? from <= md && md <= to : md >= from || md <= to);

// The season's stickers (with a few everyday ones), and the rest under More.
export function stickerTray(today: string): { season: string; now: string[]; more: string[] } {
  const md = today.slice(5);
  const sets = SETS.filter((s) => within(md, s.from, s.to));
  const now = [...new Set([...sets.flatMap((s) => s.kinds), ...EVERYDAY])];
  const more = Object.keys(ART).filter((k) => !now.includes(k));
  return { season: sets[0]?.name ?? "Everyday", now, more };
}

export const stickerName = (kind: string) => ART[kind]?.name ?? "Sticker";

// A sticker texted in: "mine:<id>" (its picture is kept by Oma).
export const MINE = "mine:";

// Ours shows this many at a time; more come as the picker scrolls to its end.
export const OURS_PAGE = 60;

// Ours' starting category tabs (GVAS sends the household's own; this is for an older GVAS).
export const OURS_CATEGORIES = ["Family", demoName("Murphy and pets"), "Food", "Holidays", "Places", "Funny", "Other"];
export const ALL = "All";
export const categoryOf = (s: { category?: string }) => s.category || "Other";

// The tabs over Ours: All, then each category that holds a sticker (every one with `every`).
export function OursTabs({ mine, categories = OURS_CATEGORIES, every = false, at, onAt, pill }: {
  mine: { category?: string }[];
  categories?: string[];
  every?: boolean;
  at: string;
  onAt: (tab: string) => void;
  pill: (on: boolean) => CSSProperties;
}) {
  const count = (tab: string) => mine.filter((s) => categoryOf(s) === tab).length;
  const known = [...categories, ...mine.map(categoryOf).filter((c) => !categories.includes(c))];
  const tabs = [ALL, ...new Set(known)].filter((t) => t === ALL || every || count(t) > 0);
  if (mine.length === 0) return null;
  return (
    <div className="mt-2 flex gap-1.5 overflow-x-auto pb-1" role="group" aria-label="Ours categories">
      {tabs.map((t) => (
        <button key={t} type="button" aria-pressed={at === t} onClick={() => onAt(t)} className="min-h-11 shrink-0 whitespace-nowrap rounded-full border px-3 text-[14px] font-semibold" style={pill(at === t)}>
          {t} <span className="font-normal opacity-70">{t === ALL ? mine.length : count(t)}</span>
        </button>
      ))}
    </div>
  );
}

// Put at the end of a long picker: tells it to show more once it scrolls into view.
export function ShowMore({ onMore }: { onMore: () => void }) {
  const at = useRef<HTMLDivElement>(null);
  const more = useRef(onMore);
  useEffect(() => {
    more.current = onMore;
  });
  useEffect(() => {
    const el = at.current;
    if (!el) return;
    const seen = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && more.current(), { rootMargin: "200px" });
    seen.observe(el);
    return () => seen.disconnect();
  }, []);
  return <div ref={at} aria-hidden className="col-span-full h-px" />;
}

// thumb: the picker's small copy, loaded only as it scrolls into view.
export function StickerArt({ kind, thumb = false }: { kind: string; thumb?: boolean }) {
  if (kind.startsWith(MINE)) {
    return (
      // The board's small copy has its outline and shadow drawn on, in 18% of room on
      // every side, so the sticker itself fills the same spot as before.
      <span className="relative block h-full w-full">
        {/* eslint-disable-next-line @next/next/no-img-element -- a private, cookie-gated picture. */}
        <img
          src={`/display/stickers/${encodeURIComponent(kind.slice(MINE.length))}?size=${thumb ? "thumb" : "board"}`}
          alt=""
          draggable={false}
          decoding="async"
          loading={thumb ? "lazy" : undefined}
          className="pointer-events-none absolute max-w-none object-contain"
          style={{ inset: "-18%", width: "136%", height: "136%" }}
        />
      </span>
    );
  }
  const art = ART[kind];
  if (!art) {
    return (
      <svg viewBox="0 0 100 100" className="h-full w-full" aria-hidden>
        <text x="50" y="54" fontSize="78" textAnchor="middle" dominantBaseline="middle">{kind}</text>
      </svg>
    );
  }
  return <svg viewBox="0 0 100 100" className="h-full w-full" aria-hidden style={{ filter: "drop-shadow(0 2px 2px rgba(0,0,0,.35))" }} dangerouslySetInnerHTML={{ __html: art.svg }} />;
}
