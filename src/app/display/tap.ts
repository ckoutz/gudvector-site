// What a tap on a Pinboard item (a sticky, card or picture) does.
// "swallow": the end of a move, or a tap off the controls of a picked-up item.
// "raise": the item is partly under another, so the tap only brings it to the
// front, even on one of its own lines or buttons; nothing is checked off,
// added or opened until it is in front.
// "pass": the tap does what it always does (a line checks off, + adds, the rest enlarges).
export type TapOnItem = "swallow" | "raise" | "pass";

export function tapOnItem(tap: { justMoved: boolean; heldHere: boolean; onOwnControl: boolean; covered: () => boolean }): TapOnItem {
  if (tap.justMoved || (tap.heldHere && !tap.onOwnControl)) return "swallow";
  if (!tap.heldHere && tap.covered()) return "raise";
  return "pass";
}
