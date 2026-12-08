import { test } from "node:test";
import assert from "node:assert/strict";
import { idleCloseMs, onAsk, onOutsideTap, typed } from "./draft.ts";

const empty = { title: "", location: "", notes: "", editing: false };
const dinner = { ...empty, title: "Family dinner" };

test("a typed event is kept when the calendar behind the form is tapped", () => {
  assert.equal(onAsk(true, dinner), "keep");
  assert.equal(onAsk(true, { ...empty, notes: "bring pie" }), "keep");
  assert.equal(onAsk(true, { ...empty, editing: true }), "keep");
});

test("an empty or closed form starts fresh", () => {
  assert.equal(onAsk(true, empty), "start");
  assert.equal(onAsk(false, dinner), "start");
  assert.equal(onAsk(true, { ...empty, title: "   " }), "start");
});

test("a tap outside closes only an empty form", () => {
  assert.equal(onOutsideTap(empty), "close");
  assert.equal(onOutsideTap(dinner), "keep");
});

test("a typed form waits longer before closing by itself", () => {
  assert.equal(idleCloseMs(empty), 60_000);
  assert.ok(idleCloseMs(dinner) >= 10 * 60_000);
  assert.equal(typed(dinner), true);
});
