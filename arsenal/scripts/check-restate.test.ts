// 言い直しを確かめて回をまたいで重ねるスクリプト（check-restate.ts）のテスト。問題の重い軽い（同じファイルの problems と origins）も、ここから確かめる。
import { expect, test } from "bun:test";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const lines = [1, 2].map((n) => ({ n, where: `mechanism ${n}`, text: `line ${n}` }));
const names = {
  lines,
  own_names: ["retry_queue.ts", "hono"],
  means_words: [
    { word: "retryQueue", kind: "id" },
    { word: "再送キュー方式", kind: "ja" },
  ],
};
const deps = { deps: [{ name: "hono", version: "4.0.0", ecosystem: "npm" }], notes: [] };
const line = (n: number, over: object = {}) => ({ n, problem: `need ${n}`, activity: "work", field: "a field", proposed: `means ${n}`, arises_from: 0, queries: [`how to ${n}`], deps: [], ...over });
const yes = (n: number[]) => ({ items: n.map((i) => ({ n: i, presupposes: false, why: "" })) });
// 結果の全部はファイルに書き、出力には done、round、rejection と path を返すので、path のファイルの中身に path を足して返す。
// 前の回（prev）には、前の run の返した物を JSON にして渡す。スクリプトは、その path のファイルを読む。
function run(classes: object[], leak: object, prev = "", extra: Partial<typeof names> = {}) {
  const env = {
    PATH: process.env.PATH ?? "",
    ARTIFACTS_DIR: mkdtempSync(join(tmpdir(), "check-restate-")),
    INPUTS_RESTATED: JSON.stringify({ classes }),
    INPUTS_LEAK: JSON.stringify(leak),
    INPUTS_NAMES: JSON.stringify({ ...names, ...extra }),
    INPUTS_DEPS: JSON.stringify(deps),
    INPUTS_PREV: prev,
  };
  const child = Bun.spawnSync([process.execPath, join(import.meta.dir, "check-restate.ts")], { env });
  if (child.exitCode !== 0) throw new Error(child.stderr.toString());
  const out = JSON.parse(child.stdout.toString());
  const whole = JSON.parse(readFileSync(out.path, "utf8"));
  expect(Object.keys(out).sort()).toEqual(["done", "fields", "path", "rejection", "round"]);
  expect(out).toMatchObject({ done: whole.done, round: whole.round, rejection: whole.rejection });
  return { ...whole, fields: out.fields, path: out.path };
}
// 書き換えた前の回の結果を、ファイルに書いて、前の回の出力の形にする。
function prevOf(state: object) {
  const path = join(mkdtempSync(join(tmpdir(), "check-restate-prev-")), "round.json");
  writeFileSync(path, JSON.stringify(state));
  return JSON.stringify({ path });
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

test("分野の文に対象の名前があれば、ほかの欄と同じく差し戻す（分野の文は、地図を作る段の検索に出る）", () => {
  const out = run([line(1), line(2, { field: "tools like retry_queue.ts" })], yes([1, 2]));
  expect(out.rejection).toEqual(['round 1: line 2: field has names of the target ["retry_queue.ts"]']);
});

test("決まった行の分野の文を、重ねずに行の順に返す（後の回で言い直す行に、同じ文を使わせる）", () => {
  const out = run([line(1, { field: "f b" }), line(2, { field: "f a", queries: ["retry_queue.ts design"] })], yes([1, 2]));
  expect(out.fields).toEqual(["f b"]);
  expect(run([line(1, { field: "f a" }), line(2, { field: "f a" })], yes([1, 2])).fields).toEqual(["f a"]);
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

test("前の回で軽い問題だけだった行は、後の回に重い問題の答えしか無くても、前の答えを残す。名指し返し合う行と、無い行を名指す行は重い問題にする", () => {
  const first = run([line(1), line(2, { problem: "再送キュー方式の話" })], yes([1, 2]));
  const second = run([line(1), line(2, { queries: ["retry_queue.ts design"] })], yes([1, 2]), JSON.stringify(first));
  expect(second.accepted[1]).toMatchObject({ n: 2, problem: "再送キュー方式の話" });
  expect(second.missing).toEqual([]);
  const mutual = run([line(1, { arises_from: 2 }), line(2, { arises_from: 1 })], yes([1, 2]));
  expect(mutual.missing[0].why).toContain("whose arises_from names line 1 back");
  expect(run([line(1, { arises_from: 5 }), line(2)], yes([1, 2])).missing[0].why).toContain("arises_from must be 0 or the number of another line");
});

test("番号に当たらない答えと、1 から 3 でない検索語の数は差し戻す。前の回に決まった行どうしの合わない名指しは、0 にして訳を残す", () => {
  const out = run([line(1, { queries: [] }), line(2), line(7)], yes([1, 2]));
  expect(out.rejection).toEqual(["round 1: an entry names line 7, which is not a request line (1 to 2)", "round 1: line 1: queries must be 1 to 3 strings"]);
  const first = run([line(1), line(2, { queries: ["retry_queue.ts design"] })], yes([1, 2]));
  const second = run([line(1, { problem: "uses retryQueue" }), line(2, { arises_from: 1, proposed: "" })], yes([1, 2]), JSON.stringify(first));
  expect(second.accepted[1]).toMatchObject({ n: 2, arises_from: 1 });
  const third = run([line(1), line(2, { arises_from: 1 })], yes([1, 2]), prevOf({ ...first, clean: { 1: line(1, { proposed: "" }) } }));
  expect(third.accepted[1]).toMatchObject({ n: 2, arises_from: 0, unchecked: ["line 2: arises_from names line 1, which proposes no means among the accepted answers; compared on its own"] });
});
