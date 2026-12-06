// Event colours by kind, all in one place: change a tint or the words that
// pick a kind here. The body takes its kind's soft tint; the person's colour
// stays on the stripe and the dots. A title matching no kind keeps the
// person's colour. Kinds are tried in order, so the first match wins (errands before
// health, work and chores, so "Costco run" and "Post office" are errands).
export type Kind = "travel" | "work" | "health" | "kids" | "chores" | "errands" | "family";

export const KINDS: [Kind, RegExp][] = [
  ["travel", /\b(flights?|fly|flying|airport|trip|vacation|hotel|tahoe|weekend away)\b|→|✈/i],
  ["errands", /\b(costco|grocery|groceries|errands?|pick up|car wash|haircut|dry cleaning|store|shopping|gas|bank|post office)\b/i],
  ["work", /\b(work|working|meeting|call|shift|office|conference)\b/i],
  ["health", /\b(gym|pilates|yoga|run|workout|dentist|doctor|vet|checkup|physio|bike|swim)\b/i],
  ["kids", /\b(school|class|soccer|practice|recital|lessons?|party|birthday|camp)\b/i],
  ["chores", /\b(trash|recycling|clean|cleaning|laundry|chores?|dishwasher)\b/i],
  ["family", /\b(dinner|lunch|brunch|movie|pizza|market|family|bbq|picnic)\b/i],
];

// Light theme: pale tints under dark text.
export const TINT_DAY: Record<Kind, string> = {
  travel: "#dce9f8", // light blue
  work: "#e7e3f4", // lavender
  health: "#dcefdd", // mint
  kids: "#fbf0c6", // butter yellow
  chores: "#ecebe5", // warm gray
  errands: "#d9efec", // aqua
  family: "#fbe2d2", // peach
};

// Dark theme: deep tints under the person's light text.
export const TINT_NIGHT: Record<Kind, string> = {
  travel: "#1b2d42",
  work: "#28243c",
  health: "#1c3121",
  kids: "#3a3416",
  chores: "#2b2b28",
  errands: "#173633",
  family: "#3c261a",
};

export function kindOf(title: string): Kind | null {
  return KINDS.find(([, words]) => words.test(title))?.[0] ?? null;
}

export function tint(title: string, night: boolean, personal: string): string {
  const kind = kindOf(title);
  return kind ? (night ? TINT_NIGHT : TINT_DAY)[kind] : personal;
}
