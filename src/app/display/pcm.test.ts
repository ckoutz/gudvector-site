import { test } from "node:test";
import assert from "node:assert/strict";
import { pcmReader } from "./pcm.ts";

test("samples come out in order even when a piece splits one", () => {
  const read = pcmReader();
  // 0x0000, 0x4000 (+0.5), 0xC000 (-0.5), 0x7FFF, 0x8000 (-1), split after an odd byte.
  const bytes = [0x00, 0x00, 0x00, 0x40, 0x00, 0xc0, 0xff, 0x7f, 0x00, 0x80];
  const first = read(Uint8Array.from(bytes.slice(0, 3)));
  const rest = read(Uint8Array.from(bytes.slice(3)));
  assert.deepEqual([...first], [0]);
  assert.deepEqual([...rest].map((v) => Math.round(v * 1000) / 1000), [0.5, -0.5, 1, -1]);
});

test("an empty or one-byte piece gives no samples yet", () => {
  const read = pcmReader();
  assert.equal(read(new Uint8Array()).length, 0);
  assert.equal(read(Uint8Array.of(0x00)).length, 0);
  assert.deepEqual([...read(Uint8Array.of(0x40))], [0.5]);
});
