import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import ts from "typescript";

const source = ts.transpileModule(readFileSync(new URL("./demo.ts", import.meta.url), "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;

function load(env: Record<string, string>) {
  const exports = {} as typeof import("./demo");
  runInNewContext(source, { exports, process: { env } });
  return exports;
}

const CODE = "k3V9xQ2mT7pL4wZ8";
const UNTIL = "2026-12-17T08:00:00Z";

test("the demo is off without a long code and an end date", () => {
  assert.equal(load({}).isDemo, false);
  assert.equal(load({ OMA_DEMO_CODE: "short", OMA_DEMO_UNTIL: UNTIL }).isDemo, false);
  assert.equal(load({ OMA_DEMO_CODE: CODE }).isDemo, false);
  assert.equal(load({}).demoOpen(""), false);
});

test("only the right code opens it, and only until it ends", () => {
  const demo = load({ OMA_DEMO_CODE: CODE, OMA_DEMO_UNTIL: UNTIL });
  const before = Date.parse(UNTIL) - 1000;
  assert.equal(demo.demoOpen(CODE, before), true);
  assert.equal(demo.demoOpen(CODE.slice(0, -1) + "x", before), false);
  assert.equal(demo.demoOpen(undefined, before), false);
  assert.equal(demo.demoOpen(CODE, Date.parse(UNTIL)), false);
});

test("the demo swaps our names for made-up ones, and nothing else", () => {
  const data = { members: [{ id: "m-cam", name: "Cam" }, { id: "m-emily", name: "Emily" }], title: "Feed Murphy; Cam's flight; Camera", draft: "our ranch, built about 1950, in Concord, CA 94518. Thanks, Cameron" };
  assert.equal(JSON.stringify(load({ OMA_DEMO: "1" }).demoNamed(data)), JSON.stringify({ members: [{ id: "m-alex", name: "Alex" }, { id: "m-riley", name: "Riley" }], title: "Feed Biscuit; Alex's flight; Camera", draft: "our ranch, built about 1950, in Pine Valley, CA 95000. Thanks, Alex" }));
  assert.equal(load({}).demoNamed(data), data);
});
