// 言い直しを確かめて回をまたいで重ねるスクリプト（check-restate.ts）のテスト。問題の重い軽いは restate-problems.ts と restate-origins.ts で、ここから確かめる。
import { expect, test } from "bun:test";
import { join } from "node:path";

const lines = [1, 2].map((n) => ({ n, where: `mechanism ${n}`, text: `line ${n}` }));
const names = { lines, own_names: ["retry_queue.ts", "hono"], means_words: ["retryQueue", "再送キュー方式"] };
const deps = { deps: [{ name: "hono", version: "4.0.0", ecosystem: "npm", imported_by_touched: false }], notes: [] };
const line = (n: number, over: object = {}) => ({ n, problem: `need ${n}`, activity: "work", proposed: `means ${n}`, arises_from: 0, queries: [`how to ${n}`], deps: [], deps_why: "", ...over });
const yes = (n: number[]) => ({ items: n.map((i) => ({ n: i, presupposes: false, why: "" })) });
function run(classes: object[], leak: object, prev = "", extra: Partial<typeof names> = {}, dependencies = deps) {
  const env = {
    PATH: process.env.PATH ?? "",
    INPUTS_RESTATED: JSON.stringify({ classes }),
    INPUTS_LEAK: JSON.stringify(leak),
    INPUTS_NAMES: JSON.stringify({ ...names, ...extra }),
    INPUTS_DEPS: JSON.stringify(dependencies),
    INPUTS_PREV: prev,
  };
  const child = Bun.spawnSync([process.execPath, join(import.meta.dir, "check-restate.ts")], { env });
  if (child.exitCode !== 0) throw new Error(child.stderr.toString());
  return JSON.parse(child.stdout.toString());
}

test("問題の無い行は決まり、全部の行が決まれば終わる。依存の名前は、対象の名前に数えない", () => {
  const out = run([line(1), line(2, { problem: "how hono routes requests", deps: ["hono"] })], yes([1, 2]));
  expect(out.done).toBe(true);
  expect(out.accepted.map((a: { n: number; where: string; unchecked: string[] }) => [a.n, a.where, a.unchecked])).toEqual([
    [1, "mechanism 1", []],
    [2, "mechanism 2", []],
  ]);
  expect(out.missing).toEqual([]);
});

test("重い問題の行は差し戻し、訳を次の回に渡し、前の回で決まった行は後の回で差し替えない", () => {
  const first = run([line(1), line(2, { queries: ["retry_queue.ts design"] })], yes([1, 2]));
  expect(first.done).toBe(false);
  expect(first.missing.map((m: { n: number }) => m.n)).toEqual([2]);
  expect(first.rejection).toEqual(['round 1: line 2: queries has names of the target ["retry_queue.ts"]']);
  const second = run([line(1, { problem: "uses retryQueue" }), line(2)], yes([1, 2]), JSON.stringify(first));
  expect(second.done).toBe(true);
  expect(second.round).toBe(2);
  expect(second.accepted[0].problem).toBe("need 1");
  expect(second.rejection).toHaveLength(1);
});

test("軽い問題だけの行（漢字かカタカナの手段の語、2 人目の読み手の差し戻し、答えの無い行）は、残った問題を付けて受け取り、終わりにはしない", () => {
  const out = run([line(1, { problem: "再送キュー方式の設計" }), line(2)], { items: [{ n: 2, presupposes: true, why: "names the queue" }] });
  expect(out.done).toBe(false);
  expect(out.accepted.map((a: { unchecked: string[] }) => a.unchecked)).toEqual([
    ['line 1: problem has words of the means ["再送キュー方式"]', "line 1: the second reader did not answer for this line"],
    ["line 2: the problem class presupposes the means (a second reader): names the queue"],
  ]);
});

test("識別子の形の手段の語、欠けた行、一覧に無い依存、合わない名指しは、重い問題にする", () => {
  const out = run([line(1, { problem: "a retryQueue", deps: ["express"], arises_from: 2 }), line(2, { proposed: "" })], yes([1, 2]));
  expect(out.missing[0].why).toContain('problem has words of the means ["retryQueue"]');
  expect(out.missing[0].why).toContain('deps ["express"] are not in the dependency list');
  expect(out.missing[0].why).toContain("arises_from names line 2, which proposes no means");
  expect(run([line(1)], yes([1])).missing).toEqual([{ n: 2, why: "restate gave up after round 1: line 2: no entry (give one entry for every request line)" }]);
});

test("変えたファイルが読み込む依存があり、どれも選ばず訳も無い行は、軽い問題にする", () => {
  const touched = { deps: [{ ...deps.deps[0], imported_by_touched: true }], notes: [] };
  const out = run([line(1), line(2, { deps_why: "the class is about storage" })], yes([1, 2]), "", {}, touched);
  expect(out.accepted[0].unchecked).toEqual(["line 1: no dependency imported by the changed files is picked, and deps_why does not say why"]);
  expect(out.accepted[1].unchecked).toEqual([]);
});
