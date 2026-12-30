import { test } from "node:test";
import assert from "node:assert/strict";
import { tapOnItem } from "./tap.ts";

const tap = { justMoved: false, heldHere: false, onOwnControl: false, covered: () => false };

test("a tap on a line of a sticky that is behind only brings the sticky to the front", () => {
  assert.equal(tapOnItem({ ...tap, onOwnControl: true, covered: () => true }), "raise");
  assert.equal(tapOnItem({ ...tap, covered: () => true }), "raise");
});

test("a tap on a line of the sticky in front still checks it off", () => {
  assert.equal(tapOnItem({ ...tap, onOwnControl: true }), "pass");
  assert.equal(tapOnItem(tap), "pass");
});

test("a picked-up item keeps its own controls and swallows other taps", () => {
  let asked = false;
  const covered = () => ((asked = true), true);
  assert.equal(tapOnItem({ ...tap, heldHere: true, onOwnControl: true, covered }), "pass");
  assert.equal(tapOnItem({ ...tap, heldHere: true, covered }), "swallow");
  assert.equal(asked, false);
  assert.equal(tapOnItem({ ...tap, justMoved: true, onOwnControl: true, covered: () => true }), "swallow");
});
