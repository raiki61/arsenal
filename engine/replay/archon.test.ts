import { expect, test } from "bun:test";
import { readSubRuns } from "./archon";

const runs = (rows: object[]) => JSON.stringify({ runs: rows });
const row = (id: string, workflow: string, started: string, parent: string | null) => ({ id, workflow_name: workflow, started_at: started, parent_run_id: parent });

test("親から呼んだワークフローの子の実行を、始まった順に返す", () => {
  const text = runs([
    row("c2", "inner", "2026-12-16T00:02:00.000Z", "p"),
    row("p", "outer", "2026-12-16T00:00:00.000Z", null),
    row("c1", "inner", "2026-12-16T00:01:00.000Z", "p"),
    row("x", "inner", "2026-12-16T00:03:00.000Z", "other"),
    row("y", "else", "2026-12-16T00:04:00.000Z", "p"),
  ]);
  expect(readSubRuns(text, "p", "inner")).toEqual(["c1", "c2"]);
  expect(readSubRuns(text, "p", "missing")).toEqual([]);
});

test("一覧の形が違えば止める", () => {
  expect(() => readSubRuns(JSON.stringify({ items: [] }), "p", "inner")).toThrow("workflow runs has no runs");
  expect(() => readSubRuns(runs([{ id: "c1" }]), "p", "inner")).toThrow("a run of workflow runs");
});
