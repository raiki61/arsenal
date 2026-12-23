import { expect, test } from "bun:test";
import { LISTED, type Row, readRun, readSubRuns } from "./archon";

const runs = (rows: object[]) => JSON.stringify({ runs: rows });
const row = (id: string, workflow: string, started: string, parent: string | null) => ({ id, workflow_name: workflow, started_at: started, parent_run_id: parent });
// 親 p の記録の行（段と、行の種類）と、段 call からワークフロー inner を呼ぶ枠。ほかの段は other を呼ぶ
const p = (...lines: [step: string, type: Row["type"]][]) => ({ id: "p", rows: lines.map(([step, type]): Row => ({ type, ts: "2026-12-16T00:00:30.000Z", step, loop: [], fanOut: false })) });
const CALL = { id: "call", workflow: "inner" };
const subRuns = (text: string, parent: ReturnType<typeof p>) => readSubRuns(text, parent, CALL, ["inner", "other"]);
const START = ["call", "node_start"] as [string, Row["type"]];
const DONE = ["call", "node_complete"] as [string, Row["type"]];

test("親から呼んだワークフローの子の実行を、始まった順に返す", () => {
  const text = runs([
    row("c2", "inner", "2026-12-16T00:02:00.000Z", "p"),
    row("p", "outer", "2026-12-16T00:00:00.000Z", null),
    row("c1", "inner", "2026-12-16T00:01:00.000Z", "p"),
    row("x", "inner", "2026-12-16T00:03:00.000Z", "other"),
    row("y", "else", "2026-12-16T00:04:00.000Z", "p"),
  ]);
  expect(subRuns(text, p(START, DONE))).toEqual(["c1", "c2"]);
});

// 一覧の、親の子の実行。same は呼ぶ先と同じ名前、other はほかの段が呼ぶ名前、renamed はいまの定義のどの段も呼ばない名前
const at = "2026-12-16T00:01:00.000Z";
const OTHER = row("o1", "other", at, "p");
const RENAMED = row("r1", "was-inner", at, "p");
const FULL = Array.from({ length: LISTED }, (_, i) => row(`x${i}`, "inner", at, null));
const FAILED = ["call", "node_error"] as [string, Row["type"]];
const FULL_TOLD = "the listing is full";
const CHANGED = "probably changed after the run";
test.each([
  // [場合, 一覧, 親の記録, 止める文（止めずに空を返すなら undefined）]
  ["済んだ", [], p(START, DONE), CHANGED],
  ["済んで、ほかの段の子だけがある", [OTHER], p(START, DONE), CHANGED],
  ["済んで、一覧が上限まで埋まっている", FULL, p(START, DONE), FULL_TOLD],
  ["失敗して、一覧が上限まで埋まっている", FULL, p(START, FAILED), FULL_TOLD],
  ["失敗して、呼ぶ先の名前が後で変わった", [RENAMED], p(START, FAILED), CHANGED],
  ["始まっただけで、呼ぶ先の名前が後で変わった", [RENAMED], p(START), CHANGED],
  ["子の実行を作る前に失敗した", [OTHER], p(START, FAILED), undefined],
  ["始まっただけ", [], p(START), undefined],
  ["飛ばされた", FULL, p(["call", "node_skipped"]), undefined],
  ["まだ動いていなくて、ほかの段が済んだ", FULL, p(["else", "node_start"], ["else", "node_complete"]), undefined],
])("子の実行が一覧に無い段: %s", (_, listed, parent, told) => {
  if (told === undefined) expect(subRuns(runs(listed), parent)).toEqual([]);
  else expect(() => subRuns(runs(listed), parent)).toThrow(told);
});

test("一覧の形が違えば止める", () => {
  expect(() => subRuns(JSON.stringify({ items: [] }), p(START, DONE))).toThrow("workflow runs has no runs");
  expect(() => subRuns(runs([{ id: "c1" }]), p(START, DONE))).toThrow("a run of workflow runs");
});

test("実行の要約から、省かれていない実行の ID を読む", () => {
  const got = { id: "full-id", workflow_name: "w", status: "completed", nodes: [] };
  expect(readRun(JSON.stringify(got)).id).toBe("full-id");
  expect(() => readRun(JSON.stringify({ ...got, id: undefined }))).toThrow("workflow get has no id");
});
