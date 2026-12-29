import { expect, test } from "bun:test";
import type { Placed } from "./merge-marks";
import { split, type Told } from "./split-causes";

const mark = (id: string, line: number, ...walks: string[]): Placed => ({
  id,
  path: "a.ts",
  line,
  excerpt: "x",
  located: true,
  snags: walks.map((walk) => ({ walk, question: "knows", snag: "s" })),
  look: [],
});
const told: Told[] = [{ id: "a1", thing: "t", path: "a.ts", line: 1, cause: "c", decides: "d", gone: "g", change: "h" }];
const marks = [mark("m1", 1, "user"), mark("m2", 2, "user", "value", "value"), mark("m3", 3, "time")];

test("原因に番号を付け、印を全文に戻し、入らなかった印、2 つの原因に入った印、無い番号、印も答えも無い原因を返す", () => {
  const { causes, misplaced } = split(
    [
      { kind: "owns", cause: "a", marks: ["m1", "m2", "m2"], answers: [] },
      { kind: "fails", cause: "b", marks: ["m2", "m9"], answers: ["a1", "a9"] },
      { kind: "needless", cause: "c", marks: [], answers: ["a1"] },
      { kind: "needless", cause: "d", marks: [], answers: ["a8"] },
    ],
    marks,
    told,
  );
  expect(causes.map(({ id, kind, marks: own }) => [id, kind, own.map((m) => m.id)])).toEqual([
    ["c1", "owns", ["m1", "m2"]],
    ["c2", "fails", ["m2"]],
    ["c3", "needless", []],
    ["c4", "needless", []],
  ]);
  expect(causes.map((c) => c.answers.map((a) => a.id))).toEqual([[], ["a1"], ["a1"], []]);
  expect({ ...misplaced, missing: misplaced.missing.map((m) => m.id), repeated: misplaced.repeated.map((m) => m.id) }).toEqual({
    missing: ["m3"],
    repeated: ["m2"],
    unknown: ["m9", "a9", "a8"],
    ungrounded: ["c4"],
  });
});

test("2 つ以上のシナリオが止まった場所と、ファイルと種類ごとの数を、固まりとして返す", () => {
  const { clusters } = split([{ kind: "owns", cause: "a", marks: ["m1", "m2", "m3"], answers: [] }], marks, told);
  expect(clusters.places).toEqual([{ path: "a.ts", line: 2, marks: 3, walks: ["user", "value"], kinds: ["owns"] }]);
  expect(clusters.files).toEqual([{ path: "a.ts", marks: 5, walks: ["user", "value", "time"], kinds: ["owns"] }]);
  expect(clusters.kinds).toEqual([{ kind: "owns", causes: 1, places: 3 }]);
});

test("同じ 1 人が、たどった時と続きの問いで付けた印は、固まりを数えるとき 1 つにする", () => {
  const { clusters } = split([{ kind: "owns", cause: "a", marks: ["m1"], answers: [] }], [mark("m1", 1, "change", "asked")], []);
  expect(clusters.places).toEqual([]);
  expect(clusters.files[0]?.walks).toEqual(["change"]);
});
