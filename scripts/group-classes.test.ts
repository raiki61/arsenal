// 言い直した行を問題の種類にまとめるスクリプト（group-classes.ts）のテスト。
import { expect, test } from "bun:test";
import { join } from "node:path";

const row = (n: number, problem: string, over: object = {}) => ({
  n,
  where: `mechanism ${n}`,
  problem,
  activity: "work",
  proposed: `means ${n}`,
  arises_from: 0,
  queries: [`q${n}`],
  deps: [],
  deps_why: "",
  unchecked: [],
  ...over,
});
const deps = { deps: [{ name: "hono", version: "4.0.0", ecosystem: "npm", imported_by_touched: true }], notes: [] };
function run(accepted: object[], missing: object[] = []) {
  const env = { PATH: process.env.PATH ?? "", INPUTS_RESTATED: JSON.stringify({ accepted, missing }), INPUTS_DEPS: JSON.stringify(deps) };
  const child = Bun.spawnSync([process.execPath, join(import.meta.dir, "group-classes.ts")], { env });
  return { code: child.exitCode, out: child.exitCode === 0 ? JSON.parse(child.stdout.toString()) : null, stderr: child.stderr.toString() };
}

test("同じ問題の行を 1 つの種類にし、探す役には手段を渡さず、依存は版と一緒に渡す", () => {
  const { out } = run([row(1, "Keep  Messages"), row(2, "keep messages", { deps: ["HONO"] }), row(3, "other")]);
  expect(out.search).toEqual([
    { id: "c1", problem: "Keep  Messages", activity: "work", queries: ["q1"], deps: [deps.deps[0]] },
    { id: "c2", problem: "other", activity: "work", queries: ["q3"], deps: [] },
  ]);
  expect(JSON.stringify(out.search)).not.toContain("means");
  expect(out.problems).toEqual([
    { id: "c1", problem: "Keep  Messages" },
    { id: "c2", problem: "other" },
  ]);
  expect(out.classes[0].members.map((m: { n: number }) => m.n)).toEqual([1, 2]);
});

test("別の行の手段から生まれる問題の行は、その行の種類にも、元の水準の行として入る。合わなくなった名指しは外して訳を残す", () => {
  const { out } = run([row(1, "a"), row(2, "b", { arises_from: 1 }), row(3, "c", { arises_from: 4 })]);
  expect(out.classes[0].members).toEqual([
    { n: 1, where: "mechanism 1", proposed: "means 1", level: "line", arises_from: 0 },
    { n: 2, where: "mechanism 2", proposed: "means 2", level: "origin", arises_from: 1, problem: "b" },
  ]);
  expect(out.classes[1].members[0].level).toBe("line");
  expect(out.notes).toEqual(["line 3: arises_from 4 does not fit the answer accepted for that line, so it is compared as a line of its own"]);
});

test("言い直しで決まった行が 1 つも無ければ、行ごとの訳を付けて失敗する", () => {
  const r = run([], [{ n: 1, why: "restate gave up after round 3: line 1: no entry" }]);
  expect(r.code).not.toBe(0);
  expect(r.stderr).toContain("group-classes: no request line was restated without the target's names: restate gave up after round 3: line 1: no entry");
});
