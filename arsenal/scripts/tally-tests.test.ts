import { expect, test } from "bun:test";
import { mkdtempSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { type Answer, tally } from "./tally-tests";

const root = realpathSync(mkdtempSync(join(tmpdir(), "tally-tests-")));
writeFileSync(join(root, "a.test.ts"), 'test("one")\ntest("two")\ntest("three")\n');
writeFileSync(join(root, "a.ts"), "return days;\n");
const line = (name: string) => `test("${name}")`;
const tests = ["one", "two", "three"].map((name, i) => ({ id: `t${i + 1}`, path: "a.test.ts", name, line: line(name), lines: [i + 1], by: "added" as const }));
const by = (name: string) => [{ file: "a.test.ts", quote: line(name), how: "asserts the same days" }];
const answer = (id: string, rest: Partial<Answer> = {}): Answer => ({
  id,
  catches: "c",
  lowest_layer: "unit",
  current_layer: "unit",
  mark: "keep",
  reason: "r",
  substitutes: [],
  missed: "nothing",
  read: { subject: "a.ts", callers: "none", neighbours: "a.test.ts", origin: "the purpose" },
  break_at: { file: "a.ts", quote: "return days;", how: "return 0" },
  ...rest,
});
const run = (...answers: Answer[]) => tally(answers, tests, [], root);

test("印の付いた物、残す物を分け、全文と、代わりのテストと壊す所の照合を付けて返す", () => {
  const out = run(answer("t1", { mark: "remove", substitutes: by("two") }), answer("t2"), answer("t3", { mark: "rewrite" }));
  expect(out).toMatchObject({ checked: 3, not_checked: 0, unproven: [], left: [], unknown: [] });
  expect(out.flagged.map((t) => [t.name, t.mark])).toEqual([
    ["one", "remove"],
    ["three", "rewrite"],
  ]);
  expect(out.flagged[0]).toMatchObject({
    path: "a.test.ts",
    line: line("one"),
    substitutes: [{ how: "asserts the same days", state: "matched", lines: [2] }],
    break_at: { how: "return 0", state: "matched", lines: [1] },
  });
  expect(out.kept.map((t) => t.id)).toEqual(["t2"]);
});

test("答えの無いテストと、2 回答えたテストと、点検の前に残した物を、点検しなかった数に入れる。無い番号は別に返す", () => {
  const before = { path: "b.test.ts", name: "b", line: "b", why: "over" };
  const out = tally([answer("t1"), answer("t2"), answer("t2", { mark: "rewrite" }), answer("t9")], tests, [before], root);
  expect(out).toMatchObject({ checked: 1, not_checked: 3, flagged: [], unknown: ["t9"] });
  expect(out.left).toEqual([
    before,
    { path: "a.test.ts", name: "two", line: line("two"), why: "answered 2 times" },
    { path: "a.test.ts", name: "three", line: line("three"), why: "no answer came back" },
  ]);
});

test("証拠の欠けた印は、欠けた物を言って unproven に分ける", () => {
  const read = { subject: "a.ts", callers: "", neighbours: "a.test.ts", origin: " " };
  const cases: [Partial<Answer>, string][] = [
    [{ mark: "remove" }, "no substitute found in the repository"],
    [{ mark: "remove", substitutes: by("four") }, "no substitute found in the repository"],
    [{ mark: "remove", substitutes: by("two"), missed: "" }, "does not say what would be missed"],
    [{ mark: "remove", substitutes: by("two"), read }, "not read: callers, origin"],
    [{ mark: "shrink", read }, "not read: callers, origin"],
    [{ mark: "move", missed: "" }, "does not say what would be missed"],
    [{ mark: "remove", substitutes: by("one") }, "a substitute is itself marked remove"],
  ];
  for (const [rest, problem] of cases) {
    const out = run(answer("t1", rest), answer("t2"), answer("t3"));
    expect(out).toMatchObject({ checked: 3, flagged: [], unproven: [{ id: "t1", problem }] });
  }
});

test("互いを代わりに挙げて両方を消す印は、どちらも unproven にする", () => {
  const out = run(answer("t1", { mark: "remove", substitutes: by("two") }), answer("t2", { mark: "remove", substitutes: by("one") }), answer("t3"));
  expect(out.flagged).toEqual([]);
  expect(out.unproven.map((t) => t.id)).toEqual(["t1", "t2"]);
});
