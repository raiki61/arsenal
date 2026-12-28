import { expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { LIMIT, pick } from "./pick-tests";

// 作り物の題材: 貸し出し（lend）のテストを足し、返却（give back）のテストを直した変更。
const root = realpathSync(mkdtempSync(join(tmpdir(), "pick-tests-")));
mkdirSync(join(root, "src"));
writeFileSync(join(root, "src/lend.test.ts"), 'test("lends", () => {\n  lend();\n});\ntest("gives back", () => {\n  back(2);\n});\n');
writeFileSync(join(root, "src/lend.ts"), "export const lend = () => {};\n");
const DIFF = [
  "diff --git a/src/gone.ts b/src/gone.ts",
  "--- a/src/gone.ts",
  "+++ /dev/null",
  "@@ -1 +0,0 @@",
  "-gone",
  "diff --git a/src/lend.test.ts b/src/lend.test.ts",
  "--- a/src/lend.test.ts",
  "+++ b/src/lend.test.ts",
  "@@ -1,3 +1,6 @@",
  '+test("lends", () => {',
  "+  lend();",
  "+});",
  ' test("gives back", () => {',
  "-  back(1);",
  "+  back(2);",
  " });",
  "diff --git a/src/lend.ts b/src/lend.ts",
  "--- a/src/lend.ts",
  "+++ b/src/lend.ts",
  "@@ -0,0 +1 @@",
  "+export const lend = () => {};",
  "",
].join("\n");
const lends = { name: "lends", line: 'test("lends", () => {', near: true };
const back = { name: "gives back", line: 'test("gives back", () => {', near: false };
const files = (...tests: { name: string; line: string; near: boolean }[]) => [
  { path: "src/lend.test.ts", tests },
  { path: "src/lend.ts", tests: [] },
];

test("テストに番号と在る行を付け、変更が足した物と直した物を分ける。消したファイルは、挙がっていなくても数えない", () => {
  expect(pick(files(lends, back), root, DIFF)).toEqual({
    tests: [
      { id: "t1", path: "src/lend.test.ts", name: "lends", line: lends.line, lines: [1], by: "added" },
      { id: "t2", path: "src/lend.test.ts", name: "gives back", line: back.line, lines: [4], by: "edited" },
    ],
    left: [],
  });
});

test("変更に近い物、足した物の順に並べ、同じテストの 2 回目は落とす", () => {
  const names = (...tests: (typeof lends)[]) => pick(files(...tests), root, DIFF).tests.map((t) => t.name);
  expect(names({ ...lends, near: false }, { ...back, near: true }, { ...back, near: true })).toEqual(["gives back", "lends"]);
  expect(names(back, { ...lends, near: false })).toEqual(["lends", "gives back"]);
});

test("上限を超えた分、行が見つからない物、変更の外のファイル、挙がらなかったファイルを、訳を付けて残りに返す", () => {
  const many = Array.from({ length: LIMIT + 1 }, (_, i) => ({ ...lends, name: `lends ${i}` }));
  const over = pick(files(...many), root, DIFF);
  expect(over.tests).toHaveLength(LIMIT);
  expect(over.left).toEqual([{ path: "src/lend.test.ts", name: `lends ${LIMIT}`, line: lends.line, why: `over the limit of ${LIMIT} tests` }]);
  const { left } = pick(
    [
      { path: "src/lend.test.ts", tests: [lends, { ...back, line: 'test("loses", () => {' }] },
      { path: "src/other.test.ts", tests: [back] },
    ],
    root,
    DIFF,
  );
  expect(left.map(({ path, why }) => [path, why])).toEqual([
    ["src/lend.test.ts", "the quote is on no line of the file"],
    ["src/other.test.ts", "not a file the change touches"],
    ["src/lend.ts", "the listing does not say whether this file holds tests"],
  ]);
});

test("点検するテストが 1 件も無ければ、見つからなかった物を言って失敗する", () => {
  expect(() => pick(files(), root, DIFF)).toThrow("adds or edits no test");
  expect(() => pick(files({ ...lends, line: "none" }), root, DIFF)).toThrow("src/lend.test.ts lends: the quote is on no line of the file");
});
