import { expect, test } from "bun:test";
import { mkdtempSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { asked, type Mark, merge, type Walk } from "./merge-marks";

const root = realpathSync(mkdtempSync(join(tmpdir(), "merge-marks-")));
writeFileSync(join(root, "a.ts"), "one();\nsame();\n\nfour();\nsame();\n");
const diff = `diff --git a/a.ts b/a.ts
--- a/a.ts
+++ b/a.ts
@@ -1,1 +1,5 @@
 one();
+same();
+
+four();
+same();
diff --git a/gone.ts b/gone.ts
--- a/gone.ts
+++ /dev/null
@@ -1,1 +0,0 @@
-old();
`;
const mark = (line: number, excerpt: string, rest: Partial<Mark> = {}): Mark => ({ path: "a.ts", line, excerpt, question: "knows", snag: "s", look: [], ...rest });
const walk = (marks: Mark[], stops: [number, number][] = [[1, 5]]): Walk => ({ status: "done", reason: "", marks, stops: stops.map(([from, to]) => ({ path: "./a.ts", from, to, does: "d" })) });

test("同じ場所の印は、行の数え違いがあっても 1 つにまとめ、どのシナリオの印かを残す。写しの無い印も落とさない", () => {
  const { marks } = merge(
    [
      ["user", walk([mark(6, "same();", { look: ["b.ts:1"] })])],
      ["value", walk([mark(4, "same();", { path: "./a.ts", question: "name", look: ["b.ts:1", "c.ts:2"] }), mark(1, "same();"), mark(9, "none();")])],
    ],
    root,
    diff,
  );
  expect(marks.map(({ id, line, located, snags }) => [id, line, located, snags.map((s) => s.walk)])).toEqual([
    ["m1", 2, true, ["value"]],
    ["m2", 5, true, ["user", "value"]],
    ["m3", 9, false, ["value"]],
  ]);
  expect(marks[1]?.look).toEqual(["b.ts:1", "c.ts:2"]);
});

test("どのシナリオも立ち止まらなかった、変更の足した行を返す。空の行は数えず、行を足していないファイルは、立ち止まったかだけを見る", () => {
  const out = (...walks: Walk[]) =>
    merge(
      walks.map((w, i) => [`w${i}`, w]),
      root,
      diff,
    ).unwalked;
  expect(out(walk([], [[1, 2]]), walk([], [[5, 5]]))).toEqual([
    { path: "a.ts", lines: [{ from: 4, to: 4 }] },
    { path: "gone.ts", lines: [] },
  ]);
  expect(out(walk([], [[1, 1]]))[0]).toEqual({ path: "a.ts", lines: [{ from: 2, to: 5 }] });
  const all = walk([], [[1, 5]]);
  expect(out({ ...all, stops: [...all.stops, { path: "gone.ts", from: 1, to: 1, does: "d" }] })).toEqual([]);
});

test("聞き返すシナリオは、1 回目と続きの答えの両方を、段ごとに 1 件だけ並べる。どちらかが無いか、答えが 1 つも無ければ失敗する", () => {
  const answer = { thing: "t", path: "a.ts", line: 1, cause: "c", decides: "d", gone: "g", change: "h" };
  const run = { node: "w__run", value: { ...walk([mark(1, "one();")]), answers: [] } };
  const followup = { node: "w__followup", value: { ...walk([]), answers: [answer] } };
  const { walks, answers } = asked([run, followup, run]);
  expect(walks.map(([name, { marks }]) => [name, marks.length])).toEqual([
    ["change", 1],
    ["asked", 0],
  ]);
  expect(answers).toEqual([answer]);
  expect(() => asked([run])).toThrow("gave 1 outputs");
  expect(() => asked([run, { ...followup, value: run.value }])).toThrow("answered about nothing");
});
