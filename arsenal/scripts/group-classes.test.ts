// 言い直した行を問題の種類にまとめるスクリプト（group-classes.ts）のテスト。
import { expect, test } from "bun:test";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const row = (n: number, problem: string, over: object = {}) => ({
  n,
  where: `mechanism ${n}`,
  problem,
  activity: "work",
  field: "field one",
  proposed: `means ${n}`,
  arises_from: 0,
  queries: [`q${n}`],
  deps: [],
  unchecked: [],
  ...over,
});
const deps = { deps: [{ name: "hono", version: "4.0.0", ecosystem: "npm" }], notes: [] };
// 言い直しの結果はファイルで受け取り、classes はファイルに書いて path を返すので、out には、出力の search と、path のファイルの classes を並べる。
function run(accepted: object[], missing: object[] = []) {
  const dir = mkdtempSync(join(tmpdir(), "group-classes-"));
  writeFileSync(join(dir, "restated.json"), JSON.stringify({ accepted, missing }));
  const env = { PATH: process.env.PATH ?? "", ARTIFACTS_DIR: dir, INPUTS_RESTATED: join(dir, "restated.json"), INPUTS_DEPS: JSON.stringify(deps) };
  const child = Bun.spawnSync([process.execPath, join(import.meta.dir, "group-classes.ts")], { env });
  if (child.exitCode !== 0) return { code: child.exitCode, out: null, stderr: child.stderr.toString() };
  const stdout = JSON.parse(child.stdout.toString());
  expect(Object.keys(stdout)).toEqual(["search", "fields", "path"]); // 育つ classes を、出力に戻さない
  const { search, fields, path } = stdout;
  return { code: 0, out: { search, fields, path, ...JSON.parse(readFileSync(path, "utf8")) }, stderr: child.stderr.toString() };
}

test("同じ問題の行を 1 つの種類にし、探す役には手段を渡さず、依存は版と一緒に渡す", () => {
  const { out } = run([row(1, "Keep  Messages"), row(2, "keep messages", { deps: ["HONO"] }), row(3, "other")]);
  expect(out.search).toEqual([
    { id: "c1", problem: "Keep  Messages", activity: "work", queries: ["q1"], deps: [deps.deps[0]] },
    { id: "c2", problem: "other", activity: "work", queries: ["q3"], deps: [] },
  ]);
  expect(JSON.stringify(out.search)).not.toContain("means");
  expect(out.classes[0].members.map((m: { n: number }) => m.n)).toEqual([1, 2]);
  expect(out.path).toEndWith(join("group", "classes.json"));
});

test("別の行の手段から生まれる問題の行は、その行の種類にも、level を origin にして入る", () => {
  const { out } = run([row(1, "a"), row(2, "b", { arises_from: 1 }), row(3, "c")]);
  expect(out.classes[0].members).toEqual([
    { n: 1, where: "mechanism 1", proposed: "means 1", level: "line", arises_from: 0 },
    { n: 2, where: "mechanism 2", proposed: "means 2", level: "origin", arises_from: 1, problem: "b" },
  ]);
  expect(out.classes[1].members).toEqual([{ n: 2, where: "mechanism 2", proposed: "means 2", level: "line", arises_from: 1 }]);
});

test("種類の分野は最初の行の分野で、分野は字が同じ物を 1 つにして種類の順に並べる", () => {
  const { out } = run([row(1, "a"), row(2, "b", { field: "field two" }), row(3, "a", { field: "field two" }), row(4, "c")]);
  expect(out.classes.map((c: { field: string }) => c.field)).toEqual(["field one", "field two", "field one"]);
  expect(out.fields).toEqual(["field one", "field two"]);
});

test("言い直しで決まった行が 1 つも無ければ、行ごとの訳を付けて失敗する", () => {
  const r = run([], [{ n: 1, why: "restate gave up after round 3: line 1: no entry" }]);
  expect(r.code).not.toBe(0);
  expect(r.stderr).toContain("group-classes: no request line was restated without the target's names: restate gave up after round 3: line 1: no entry");
});
