import { expect, test } from "bun:test";
import { type Row, readSubRuns } from "./archon";

const runs = (rows: object[]) => JSON.stringify({ runs: rows });
const row = (id: string, workflow: string, started: string, parent: string | null) => ({ id, workflow_name: workflow, started_at: started, parent_run_id: parent });
// 呼んだ段 call の、親の記録の行
const did = (...types: Row["type"][]) => types.map((type): Row => ({ type, ts: "2026-12-16T00:00:30.000Z", step: "call", loop: [], fanOut: false }));
const RAN = did("node_start", "node_complete");

test("親から呼んだワークフローの子の実行を、始まった順に返す", () => {
  const text = runs([
    row("c2", "inner", "2026-12-16T00:02:00.000Z", "p"),
    row("p", "outer", "2026-12-16T00:00:00.000Z", null),
    row("c1", "inner", "2026-12-16T00:01:00.000Z", "p"),
    row("x", "inner", "2026-12-16T00:03:00.000Z", "other"),
    row("y", "else", "2026-12-16T00:04:00.000Z", "p"),
  ]);
  expect(readSubRuns(text, "p", RAN, "call", "inner")).toEqual(["c1", "c2"]);
});

test("呼んだ段が動いたのに、子の実行が一覧に無ければ止める", () => {
  const other = row("x", "inner", "2026-12-16T00:03:00.000Z", "other");
  const parent = row("p", "outer", "2026-12-16T00:00:00.000Z", null);
  const told = "node call of run p ran, but its child run of inner is not among the";
  expect(() => readSubRuns(runs([other]), "p", RAN, "call", "inner")).toThrow(told);
  expect(() => readSubRuns(runs([other, parent]), "p", RAN, "call", "inner")).toThrow(told);
  // 失敗した段: 親まで一覧に無ければ、子の実行が件数の上限から漏れたのかもしれない
  expect(() => readSubRuns(runs([other]), "p", did("node_start", "node_error"), "call", "inner")).toThrow(told);
});

test("呼んだ段が飛ばされたか、まだ動いていないか、子の実行を作る前に失敗したなら、子の実行は無い", () => {
  const listed = runs([row("p", "outer", "2026-12-16T00:00:00.000Z", null)]);
  expect(readSubRuns(runs([]), "p", did("node_skipped"), "call", "inner")).toEqual([]);
  expect(readSubRuns(runs([]), "p", [], "call", "inner")).toEqual([]);
  expect(readSubRuns(listed, "p", did("node_start", "node_error"), "call", "inner")).toEqual([]);
});

test("一覧の形が違えば止める", () => {
  expect(() => readSubRuns(JSON.stringify({ items: [] }), "p", RAN, "call", "inner")).toThrow("workflow runs has no runs");
  expect(() => readSubRuns(runs([{ id: "c1" }]), "p", RAN, "call", "inner")).toThrow("a run of workflow runs");
});
