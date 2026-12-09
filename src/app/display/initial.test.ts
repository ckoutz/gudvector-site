import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import ts from "typescript";
import type { DisplayResult } from "../../lib/household";
import type { View } from "./shared";

const compile = (file: string) => ts.transpileModule(readFileSync(new URL(file, import.meta.url), "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const shared = {};
runInNewContext(compile("./shared.ts"), { exports: shared });
const source = compile("./initial.ts");
const day = "2026-10-26|2026-10-27";
const sidebar = "2026-10-12|2026-11-17";

function setup(view: View, { monday = false, zone = "America/Los_Angeles", retry = "" } = {}) {
  const calls: string[] = [];
  const exports = {} as typeof import("./initial");
  const modules = {
    "next/headers": { cookies: async () => ({ get: () => undefined }) },
    "@/lib/household": {
      fetchDisplay: async (_key: string, start: string, end: string): Promise<DisplayResult> => {
        const dates = `${start}|${end}`;
        const fails = dates === retry && !calls.includes(dates);
        calls.push(dates);
        if (fails) return { ok: false, status: "unavailable" };
        return {
          ok: true,
          data: { members: [], time_zone: zone, screen: { view, week_start: monday ? "mon" : "sun" } },
        } as DisplayResult;
      },
    },
    "@/lib/samples": { samplesState: () => "off" },
    "./shared": shared,
  };
  class FixedDate extends Date {
    constructor() { super("2026-10-26T20:00:00Z"); }
  }
  runInNewContext(source, { exports, require: (id: keyof typeof modules) => modules[id], Date: FixedDate });
  return { calls, load: (asked: View | null = null) => exports.loadInitial("test-key", asked, null) };
}

for (const [view, expected] of [
  ["day", [day, sidebar]],
  ["board", [day, sidebar]],
  ["week", [day, sidebar, "2026-10-25|2026-11-01"]],
  ["month", [day, sidebar, "2026-09-27|2026-11-01"]],
] as const) {
  test(`opening the saved ${view} view fetches each range once`, async () => {
    const { calls, load } = setup(view);
    const result = await load();
    assert.notEqual(result, "unauthorized");
    if (result === "unauthorized") return;
    assert.equal(result.view, view);
    assert.ok(result.data && result.upcoming);
    assert.deepEqual(calls, expected);
  });
}

test("an explicit Monday-start Month reuses the sidebar but fetches the corrected month", async () => {
  const { calls, load } = setup("day", { monday: true });
  await load("month");
  assert.deepEqual(calls, ["2026-09-27|2026-11-01", sidebar, "2026-09-28|2026-11-02"]);
});

test("a failed sidebar fetch is retried in the corrected view", async () => {
  const { calls, load } = setup("board", { retry: sidebar });
  const result = await load();
  assert.notEqual(result, "unauthorized");
  if (result === "unauthorized") return;
  assert.ok(result.upcoming);
  assert.deepEqual(calls, [day, sidebar, sidebar]);
});

test("a different household date fetches both new ranges", async () => {
  const { calls, load } = setup("day", { zone: "Pacific/Kiritimati" });
  await load();
  assert.deepEqual(calls, [day, sidebar, "2026-10-27|2026-10-28", "2026-10-13|2026-11-18"]);
});

test("separate page loads do not share successful responses", async () => {
  const { calls, load } = setup("board");
  await load();
  await load();
  assert.deepEqual(calls, [day, sidebar, day, sidebar]);
});
